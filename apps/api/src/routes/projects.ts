import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { createAlert } from '../lib/alerts.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  requirePermissions,
  requireAnyPermission,
  getEmployeePermissions,
  isWorkspaceOwner,
} from '../middleware/permissions.js';
import {
  createProjectSchema,
  updateProjectSchema,
  updateProjectStatusSchema,
  createProjectTmRecipientSchema,
  updateProjectTmRecipientSchema,
  PERMISSIONS,
  type ProjectTmRecipientResponse,
  getFullName,
} from '@spectra/shared';
import { generateProjectPdf, type ProjectPdfData } from '../lib/project-pdf.js';
import { calculateBenefitLineItemAmount } from '../lib/payroll-helpers.js';

const router = Router();
const updateProjectBillingScheduleSchema = updateProjectSchema.pick({
  isRecurringBilling: true,
  pencilCopyMonthlyDate: true,
  invoiceMonthlyDate: true,
});

/**
 * GET /api/projects
 * Returns a list of all projects. No specific permission required, just auth.
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const projects = await prisma.project.findMany({
      include: {
        customer: { select: { name: true, isActive: true } },
      },
      orderBy: { jobNumber: 'asc' },
    });

    const data = projects.map((p) => ({
      id: p.id,
      name: p.name,
      jobNumber: p.jobNumber,
      customerId: p.customerId,
      startDate: p.startDate?.toISOString() ?? null,
      completionDeadline: p.completionDeadline?.toISOString() ?? null,
      isCompleted: p.isCompleted,
      customerName: p.customer.name,
      customerIsActive: p.customer.isActive,
      jobStatus: p.jobStatus,
    }));

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch projects');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/projects/:id
 * Returns project detail with financial summary.
 * Permission: projects:view or projects:manager
 */
router.get(
  '/:id',
  requireAuth,
  requireAnyPermission([PERMISSIONS.PROJECTS_VIEW]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid project ID' });
        return;
      }

      const project = await prisma.project.findUnique({
        where: { id },
        include: {
          customer: { select: { name: true } },
          projectManager: { select: { id: true, name: true } },
        },
      });

      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }

      // Calculate financial summary
      const timeEntries = await prisma.timeEntry.findMany({
        where: { projectId: id, status: 'APPROVED_BY_PAYROLL' },
        include: {
          payClassification: { select: { hourlyRate: true } },
          employee: {
            select: {
              defaultPayClassificationId: true,
              defaultBenefitsId: true,
              workersCompRate: true,
              benefitsAppliedToPto: true,
            },
          },
        },
      });

      // Collect unique benefit IDs from time entries and employees for bulk loading
      const benefitIds = new Set<string>();
      for (const entry of timeEntries) {
        const bId = entry.benefitsId ?? entry.employee.defaultBenefitsId;
        if (bId) benefitIds.add(bId);
      }

      // Bulk-load all referenced benefits with their line items
      const benefitsMap = new Map<
        string,
        {
          lineItems: {
            isDeduction: boolean;
            isHourly: boolean;
            hourlyRate: number | null;
            percentage: number | null;
          }[];
        }
      >();
      if (benefitIds.size > 0) {
        const benefitsRecords = await prisma.benefits.findMany({
          where: { id: { in: [...benefitIds] } },
          include: {
            lineItems: {
              select: { isDeduction: true, isHourly: true, hourlyRate: true, percentage: true },
            },
          },
        });
        for (const b of benefitsRecords) {
          benefitsMap.set(b.id, { lineItems: b.lineItems });
        }
      }

      const PAYROLL_TAX_RATE = 0.0765;

      let totalHoursWorked = 0;
      let laborSpent = 0;
      let laborBaseCost = 0;
      let laborEmployerBenefits = 0;
      let laborPayrollTax = 0;
      let laborWorkersComp = 0;

      for (const entry of timeEntries) {
        const rate = entry.payClassification?.hourlyRate ?? 0;
        const stHours = entry.standardTimeHours;
        const otHours = entry.overtimeHours;
        const dtHours = entry.doubleTimeHours;
        const ptoHours =
          entry.ptoVacationHours +
          entry.ptoHolidayHours +
          entry.ptoSickHours +
          entry.ptoPersonalHours;
        totalHoursWorked += stHours + otHours + dtHours;

        const entryBaseCost = stHours * rate + otHours * rate * 1.5 + dtHours * rate * 2;
        laborBaseCost += entryBaseCost;
        laborSpent += entryBaseCost;

        // Payroll tax on base labor cost
        laborPayrollTax += entryBaseCost * PAYROLL_TAX_RATE;

        // Workers comp on base labor cost
        laborWorkersComp += entryBaseCost * (entry.employee.workersCompRate ?? 0);

        // Employer-paid benefits (not deductions)
        const benefitId = entry.benefitsId ?? entry.employee.defaultBenefitsId;
        if (benefitId) {
          const benefits = benefitsMap.get(benefitId);
          if (benefits) {
            const benefitsAppliedToPto = entry.employee.benefitsAppliedToPto ?? false;
            for (const lineItem of benefits.lineItems) {
              if (lineItem.isDeduction) continue; // Skip deductions, only employer-paid
              const itemRate = lineItem.isHourly
                ? (lineItem.hourlyRate ?? 0)
                : (lineItem.percentage ?? 0);
              const { calculatedAmount } = calculateBenefitLineItemAmount({
                isHourly: lineItem.isHourly,
                rate: itemRate,
                hourlyRate: rate,
                stHours,
                otHours,
                dtHours,
                ptoHours,
                benefitsAppliedToPto,
              });
              laborEmployerBenefits += calculatedAmount;
            }
          }
        }
      }

      const laborFullyBurdenedCost =
        laborBaseCost + laborEmployerBenefits + laborPayrollTax + laborWorkersComp;

      // Category breakdowns
      const materialAgg = await prisma.materialEntry.aggregate({
        where: { projectId: id, isApprovedByAccountsPayable: true },
        _sum: { amount: true },
      });
      const materialSpent = materialAgg._sum.amount ?? 0;

      const rentalAgg = await prisma.rentalEntry.aggregate({
        where: { projectId: id },
        _sum: { amount: true },
      });
      const rentalSpent = rentalAgg._sum.amount ?? 0;

      const subcontractorAgg = await prisma.subcontractorEntry.aggregate({
        where: { projectId: id },
        _sum: { amount: true },
      });
      const subcontractorSpent = subcontractorAgg._sum.amount ?? 0;

      const toolsGeneralAgg = await prisma.toolsGeneralExpenseEntry.aggregate({
        where: { projectId: id },
        _sum: { amount: true },
      });
      const toolsGeneralSpent = toolsGeneralAgg._sum.amount ?? 0;

      // Change orders: sum amount where isApproved = true
      const changeOrders = await prisma.changeOrderEntry.aggregate({
        where: { projectId: id, isApproved: true },
        _sum: { amount: true },
      });
      const changeOrdersApproved = changeOrders._sum.amount ?? 0;

      const billing = await prisma.billingEntry.aggregate({
        where: { projectId: id },
        _sum: { amountBilled: true, amountReceived: true },
      });

      const bidTotalHours = project.bidTotalHours ?? 0;
      const laborTotal = bidTotalHours * (project.bidAverageHourlyRate ?? 0);
      const currentAverageHourlyRate = totalHoursWorked > 0 ? laborSpent / totalHoursWorked : 0;
      const hoursRemaining = bidTotalHours - totalHoursWorked;
      const actualBurdenedHourlyRate =
        totalHoursWorked > 0 ? laborFullyBurdenedCost / totalHoursWorked : 0;
      const adjustedHoursRemaining =
        actualBurdenedHourlyRate > 0
          ? (laborTotal - laborFullyBurdenedCost) / actualBurdenedHourlyRate
          : 0;

      // T&M amount is 0 for now as TmSheet does not have a monetary total
      const tmAmount = 0;
      const totalProjectAmount = (project.projectBidAmount ?? 0) + changeOrdersApproved + tmAmount;

      // Budget fields from project estimates
      const materialBudget = project.estimateMaterialAmount ?? 0;
      const subcontractorBudget = project.estimateSubcontractorAmount ?? 0;
      const rentalBudget = project.estimateRentalAmount ?? 0;
      const toolsGeneralBudget = project.estimateToolsGeneralAmount ?? 0;

      const financialSummary = {
        projectBidAmount: project.projectBidAmount,
        totalSpent:
          laborSpent + materialSpent + rentalSpent + subcontractorSpent + toolsGeneralSpent,
        laborTotal,
        laborSpent,
        laborBaseCost,
        laborEmployerBenefits,
        laborPayrollTax,
        laborWorkersComp,
        laborFullyBurdenedCost,
        changeOrdersApproved,
        tmAmount,
        totalProjectAmount,
        materialBudget,
        materialSpent,
        materialRemaining: materialBudget - materialSpent,
        subcontractorBudget,
        subcontractorSpent,
        subcontractorRemaining: subcontractorBudget - subcontractorSpent,
        rentalBudget,
        rentalSpent,
        rentalRemaining: rentalBudget - rentalSpent,
        toolsGeneralBudget,
        toolsGeneralSpent,
        toolsGeneralRemaining: toolsGeneralBudget - toolsGeneralSpent,
        bidAmountBilled: billing._sum.amountBilled ?? 0,
        bidAmountReceived: billing._sum.amountReceived ?? 0,
        bidAverageHourlyRate: project.bidAverageHourlyRate,
        bidTotalHours: project.bidTotalHours,
        currentAverageHourlyRate,
        totalHoursWorked,
        hoursRemaining,
        actualBurdenedHourlyRate,
        adjustedHoursRemaining,
      };

      const data = {
        id: project.id,
        name: project.name,
        jobNumber: project.jobNumber,
        customerId: project.customerId,
        customerName: project.customer.name,
        siteAddress: project.siteAddress,
        billingAddress: project.billingAddress,
        startDate: project.startDate?.toISOString() ?? null,
        completionDeadline: project.completionDeadline?.toISOString() ?? null,
        dateCompleted: project.dateCompleted?.toISOString() ?? null,
        dateClosed: project.dateClosed?.toISOString() ?? null,
        invoiceNumbers: project.invoiceNumbers,
        overhead: project.overhead,
        markup: project.markup,
        projectManagerId: project.projectManagerId,
        projectManagerName: project.projectManager?.name ?? null,
        estimator: project.estimator,
        estimateNumber: project.estimateNumber,
        estimateMaterialAmount: project.estimateMaterialAmount,
        estimateSubcontractorAmount: project.estimateSubcontractorAmount,
        estimateRentalAmount: project.estimateRentalAmount,
        estimateToolsGeneralAmount: project.estimateToolsGeneralAmount,
        dateAwarded: project.dateAwarded?.toISOString() ?? null,
        jobStatus: project.jobStatus,
        customerPoNumber: project.customerPoNumber,
        generalContractor: project.generalContractor,
        generalContractorJobNumber: project.generalContractorJobNumber,
        generalContractorOfficePhoneNumber: project.generalContractorOfficePhoneNumber,
        generalContractorProjectManager: project.generalContractorProjectManager,
        generalContractorProjectManagerCellNumber:
          project.generalContractorProjectManagerCellNumber,
        generalContractorSuperIntendent: project.generalContractorSuperIntendent,
        generalContractorSuperIntendentCellNumber:
          project.generalContractorSuperIntendentCellNumber,
        projectBidAmount: project.projectBidAmount,
        bidAverageHourlyRate: project.bidAverageHourlyRate,
        bidTotalHours: project.bidTotalHours,
        isRecurringBilling: project.isRecurringBilling,
        pencilCopyMonthlyDate: project.pencilCopyMonthlyDate,
        invoiceMonthlyDate: project.invoiceMonthlyDate,
        isCompleted: project.isCompleted,
        financialSummary,
        createdAt: project.createdAt.toISOString(),
      };

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch project detail');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/projects
 * Creates a new project with user-provided jobNumber.
 * Permission: projects:create
 */
router.post(
  '/',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const parsed = createProjectSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const customer = await prisma.customer.findUnique({
        where: { id: parsed.data.customerId },
      });
      if (!customer) {
        res.status(400).json({ error: 'Customer not found' });
        return;
      }

      // Validate jobNumber uniqueness
      const existingProject = await prisma.project.findUnique({
        where: { jobNumber: parsed.data.jobNumber },
      });
      if (existingProject) {
        res.status(400).json({ error: 'A project with this job number already exists' });
        return;
      }

      const {
        startDate,
        completionDeadline,
        dateAwarded,
        estimateMaterialAmount,
        estimateSubcontractorAmount,
        estimateRentalAmount,
        estimateToolsGeneralAmount,
        estimateNumber,
        ...rest
      } = parsed.data;

      const project = await prisma.project.create({
        data: {
          ...rest,
          jobNumber: parsed.data.jobNumber,
          estimateNumber: estimateNumber ?? null,
          estimateMaterialAmount: estimateMaterialAmount ?? null,
          estimateSubcontractorAmount: estimateSubcontractorAmount ?? null,
          estimateRentalAmount: estimateRentalAmount ?? null,
          estimateToolsGeneralAmount: estimateToolsGeneralAmount ?? null,
          startDate: startDate ? new Date(startDate) : null,
          completionDeadline: completionDeadline ? new Date(completionDeadline) : null,
          dateAwarded: dateAwarded ? new Date(dateAwarded) : null,
        },
      });

      // Create alert for admin and office users (excludes creator via alert service)
      try {
        const recipients = await prisma.employeePermission.findMany({
          where: { permissionName: { in: [PERMISSIONS.ALERTS_VIEW, PERMISSIONS.APPROVALS_VIEW] } },
          select: { employee: { select: { userId: true } } },
        });
        const userIds = [
          ...new Set(
            recipients.map((r) => r.employee.userId).filter((id): id is string => id !== null),
          ),
        ];
        if (userIds.length > 0) {
          await createAlert({
            type: 'NEW_PROJECT_CREATED',
            title: `New project created: ${project.jobNumber}`,
            message: `Project "${project.name}" (${project.jobNumber}) has been created.`,
            linkUrl: `/projects/${project.id}`,
            createdByUserId: (req as AuthenticatedRequest).user.id,
            recipientUserIds: userIds,
          });
        }
      } catch (alertError) {
        logger.error({ error: alertError }, 'Failed to create new project alert');
      }

      res.status(201).json({
        data: {
          ...project,
          startDate: project.startDate?.toISOString() ?? null,
          completionDeadline: project.completionDeadline?.toISOString() ?? null,
          dateCompleted: project.dateCompleted?.toISOString() ?? null,
          dateClosed: project.dateClosed?.toISOString() ?? null,
          dateAwarded: project.dateAwarded?.toISOString() ?? null,
          createdAt: project.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to create project');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/projects/:id
 * Updates a project.
 * Permission: projects:manager
 */
router.put(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid project ID' });
        return;
      }

      const parsed = updateProjectSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const existingProject = await prisma.project.findUnique({
        where: { id },
        select: { isCompleted: true },
      });
      if (!existingProject) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }

      if (existingProject.isCompleted) {
        res
          .status(400)
          .json({ error: 'Completed projects are read-only. Reopen the project to edit.' });
        return;
      }

      const {
        startDate,
        completionDeadline,
        dateAwarded,
        estimateMaterialAmount,
        estimateSubcontractorAmount,
        estimateRentalAmount,
        estimateToolsGeneralAmount,
        estimateNumber,
        ...rest
      } = parsed.data;

      const updateData: Record<string, unknown> = { ...rest };
      if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
      if (completionDeadline !== undefined)
        updateData.completionDeadline = completionDeadline ? new Date(completionDeadline) : null;
      if (dateAwarded !== undefined)
        updateData.dateAwarded = dateAwarded ? new Date(dateAwarded) : null;
      if (estimateNumber !== undefined) updateData.estimateNumber = estimateNumber ?? null;
      if (estimateMaterialAmount !== undefined)
        updateData.estimateMaterialAmount = estimateMaterialAmount ?? null;
      if (estimateSubcontractorAmount !== undefined)
        updateData.estimateSubcontractorAmount = estimateSubcontractorAmount ?? null;
      if (estimateRentalAmount !== undefined)
        updateData.estimateRentalAmount = estimateRentalAmount ?? null;
      if (estimateToolsGeneralAmount !== undefined)
        updateData.estimateToolsGeneralAmount = estimateToolsGeneralAmount ?? null;

      const project = await prisma.project.update({
        where: { id },
        data: updateData,
      });

      res.json({
        data: {
          ...project,
          startDate: project.startDate?.toISOString() ?? null,
          completionDeadline: project.completionDeadline?.toISOString() ?? null,
          dateCompleted: project.dateCompleted?.toISOString() ?? null,
          dateClosed: project.dateClosed?.toISOString() ?? null,
          dateAwarded: project.dateAwarded?.toISOString() ?? null,
          createdAt: project.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to update project');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PATCH /api/projects/:id/billing-schedule
 * Updates recurring billing schedule fields only.
 * Permission: projects:manager or accounts_receivable
 */
router.patch(
  '/:id/billing-schedule',
  requireAuth,
  requireAnyPermission([PERMISSIONS.PROJECTS_CREATE_EDIT, PERMISSIONS.AR_VIEW]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid project ID' });
        return;
      }

      const parsed = updateProjectBillingScheduleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const updateData: Record<string, unknown> = { ...parsed.data };
      if (parsed.data.isRecurringBilling === false) {
        updateData.pencilCopyMonthlyDate = null;
        updateData.invoiceMonthlyDate = null;
      }

      const project = await prisma.project.update({
        where: { id },
        data: updateData,
      });

      res.json({
        data: {
          ...project,
          startDate: project.startDate?.toISOString() ?? null,
          completionDeadline: project.completionDeadline?.toISOString() ?? null,
          dateCompleted: project.dateCompleted?.toISOString() ?? null,
          dateClosed: project.dateClosed?.toISOString() ?? null,
          dateAwarded: project.dateAwarded?.toISOString() ?? null,
          createdAt: project.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to update project billing schedule');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/projects/:id
 * Deletes a project.
 * Permission: projects:manager
 */
router.delete(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid project ID' });
        return;
      }

      await prisma.project.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete project');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PATCH /api/projects/:id/status
 * Updates the project's job status (two-stage closeout).
 * Valid transitions: ACTIVE → COMPLETED, ACTIVE → CANCELLED, COMPLETED → ACTIVE
 * Permission: projects:manager or accounts_receivable
 */
router.patch(
  '/:id/status',
  requireAuth,
  requireAnyPermission([PERMISSIONS.PROJECTS_CREATE_EDIT, PERMISSIONS.AR_VIEW]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid project ID' });
        return;
      }

      const parsed = updateProjectStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const project = await prisma.project.findUnique({ where: { id } });
      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }

      const { jobStatus: newStatus } = parsed.data;
      const isCompleted = newStatus === 'COMPLETED';
      const dateCompleted = isCompleted ? new Date() : null;
      // Set dateClosed when completing, clear when reopening
      const dateClosed = isCompleted ? new Date() : null;

      const updated = await prisma.project.update({
        where: { id },
        data: {
          jobStatus: newStatus,
          isCompleted,
          dateCompleted,
          dateClosed,
        },
      });

      res.json({
        data: {
          ...updated,
          startDate: updated.startDate?.toISOString() ?? null,
          completionDeadline: updated.completionDeadline?.toISOString() ?? null,
          dateCompleted: updated.dateCompleted?.toISOString() ?? null,
          dateClosed: updated.dateClosed?.toISOString() ?? null,
          dateAwarded: updated.dateAwarded?.toISOString() ?? null,
          createdAt: updated.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to update project status');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/projects/:id/send-to-billing
 * Creates billing entries from approved time, expenses, change orders, and T&M.
 * Also closes the project and notifies AR users.
 * Permission: projects:manager or projects:close
 */
router.post(
  '/:id/send-to-billing',
  requireAuth,
  requireAnyPermission([PERMISSIONS.PROJECTS_CREATE_EDIT, PERMISSIONS.PROJECTS_CLOSE_REOPEN]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid project ID' });
        return;
      }

      const project = await prisma.project.findUnique({ where: { id } });
      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }

      // Calculate total from approved time entries
      const timeEntries = await prisma.timeEntry.findMany({
        where: { projectId: id, status: 'APPROVED_BY_PAYROLL' },
        include: { payClassification: { select: { hourlyRate: true } } },
      });

      let laborTotal = 0;
      for (const entry of timeEntries) {
        const rate = entry.payClassification?.hourlyRate ?? 0;
        laborTotal +=
          entry.standardTimeHours * rate +
          entry.overtimeHours * rate * 1.5 +
          entry.doubleTimeHours * rate * 2;
      }

      // Calculate total from approved material entries (credit card expenses)
      const expenses = await prisma.materialEntry.aggregate({
        where: { projectId: id, isApprovedByAccountsPayable: true },
        _sum: { amount: true },
      });

      // Calculate total from approved change orders
      const changeOrders = await prisma.changeOrderEntry.aggregate({
        where: { projectId: id, isApproved: true },
        _sum: { amount: true },
      });

      const totalAmount =
        laborTotal + (expenses._sum.amount ?? 0) + (changeOrders._sum?.amount ?? 0);

      const billingEntry = await prisma.billingEntry.create({
        data: {
          projectId: id,
          stage: 'PENCIL_COPY',
          amountBilled: totalAmount,
          dateBilled: new Date(),
          notes: 'Auto-generated from send-to-billing',
        },
      });

      // Set dateClosed on the project
      await prisma.project.update({
        where: { id },
        data: { dateClosed: new Date() },
      });

      // Create PROJECT_COMPLETED alert for AR users (excludes creator via alert service)
      const arUsers = await prisma.employeePermission.findMany({
        where: { permissionName: PERMISSIONS.AR_VIEW },
        include: { employee: { select: { userId: true } } },
      });
      const recipientUserIds = arUsers
        .map((p) => p.employee.userId)
        .filter((uid): uid is string => uid !== null);
      if (recipientUserIds.length > 0) {
        const billingAuthReq = req as AuthenticatedRequest;
        await createAlert({
          type: 'PROJECT_COMPLETED',
          title: `Project ${project.jobNumber} sent to billing`,
          message: `Project "${project.name}" has been closed and sent to billing.`,
          linkUrl: `/projects/${project.id}`,
          createdByUserId: billingAuthReq.user.id,
          recipientUserIds,
        });
      }

      res.status(201).json({
        data: {
          ...billingEntry,
          dateBilled: billingEntry.dateBilled.toISOString(),
          dateReceived: billingEntry.dateReceived?.toISOString() ?? null,
          createdAt: billingEntry.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to send project to billing');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/projects/:id/tm-recipients
 * Lists all T&M email recipients for a project.
 */
router.get('/:id/tm-recipients', requireAuth, async (req, res) => {
  try {
    const projectId = parseInt(req.params.id as string);
    if (isNaN(projectId)) {
      res.status(400).json({ error: 'Invalid project ID' });
      return;
    }

    const recipients = await prisma.projectTmRecipient.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
    });

    const data: ProjectTmRecipientResponse[] = recipients.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      email: r.email,
      name: r.name,
      isSigner: r.isSigner,
      createdAt: r.createdAt.toISOString(),
    }));

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch T&M recipients');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/projects/:id/tm-recipients
 * Adds a T&M email recipient to a project.
 */
router.post('/:id/tm-recipients', requireAuth, async (req, res) => {
  try {
    const projectId = parseInt(req.params.id as string);
    if (isNaN(projectId)) {
      res.status(400).json({ error: 'Invalid project ID' });
      return;
    }

    const parsed = createProjectTmRecipientSchema.safeParse({
      ...req.body,
      projectId,
    });
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const recipient = await prisma.projectTmRecipient.create({
      data: {
        projectId: parsed.data.projectId,
        email: parsed.data.email,
        name: parsed.data.name ?? null,
        isSigner: parsed.data.isSigner ?? false,
      },
    });

    const data: ProjectTmRecipientResponse = {
      id: recipient.id,
      projectId: recipient.projectId,
      email: recipient.email,
      name: recipient.name,
      isSigner: recipient.isSigner,
      createdAt: recipient.createdAt.toISOString(),
    };

    res.status(201).json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to create T&M recipient');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/projects/:id/tm-recipients/:recipientId
 * Removes a T&M email recipient from a project.
 */
router.delete('/:id/tm-recipients/:recipientId', requireAuth, async (req, res) => {
  try {
    const recipientId = req.params.recipientId as string;

    await prisma.projectTmRecipient.delete({
      where: { id: recipientId },
    });

    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete T&M recipient');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PATCH /api/projects/:id/tm-recipients/:recipientId
 * Updates a T&M email recipient (e.g. toggle isSigner).
 */
router.patch('/:id/tm-recipients/:recipientId', requireAuth, async (req, res) => {
  try {
    const recipientId = req.params.recipientId as string;

    const parsed = updateProjectTmRecipientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const recipient = await prisma.projectTmRecipient.update({
      where: { id: recipientId },
      data: {
        ...(parsed.data.isSigner !== undefined && { isSigner: parsed.data.isSigner }),
      },
    });

    const data: ProjectTmRecipientResponse = {
      id: recipient.id,
      projectId: recipient.projectId,
      email: recipient.email,
      name: recipient.name,
      isSigner: recipient.isSigner,
      createdAt: recipient.createdAt.toISOString(),
    };

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to update T&M recipient');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/projects/:id/export-pdf
 * Generates a comprehensive project PDF for offline viewing.
 * Permission: projects:view or projects:manager
 * Financial sections are gated behind projects:view_financials.
 */
router.get(
  '/:id/export-pdf',
  requireAuth,
  requireAnyPermission([PERMISSIONS.PROJECTS_VIEW]),
  async (req, res) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid project ID' });
        return;
      }

      const project = await prisma.project.findUnique({
        where: { id },
        include: {
          customer: { select: { name: true } },
          projectManager: { select: { name: true } },
        },
      });

      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }

      // Check if user has financials permission (workspace owner bypass handled separately)
      let includeFinancials = false;
      if (authReq.user.employeeId) {
        const permsSet = await getEmployeePermissions(authReq.user.employeeId);
        const ownerBypass = await isWorkspaceOwner(authReq.user.employeeId);
        includeFinancials = ownerBypass || permsSet.has(PERMISSIONS.PROJECTS_VIEW_FINANCIALS);
      }

      // Fetch time entries with employee info for labor calculations
      const timeEntries = await prisma.timeEntry.findMany({
        where: { projectId: id, status: 'APPROVED_BY_PAYROLL' },
        include: {
          payClassification: { select: { hourlyRate: true } },
          employee: {
            select: {
              name: true,
              defaultBenefitsId: true,
              workersCompRate: true,
              benefitsAppliedToPto: true,
            },
          },
        },
        orderBy: { date: 'desc' },
      });

      // Collect benefit IDs for burdened labor cost calculation
      const benefitIds = new Set<string>();
      for (const entry of timeEntries) {
        const bId = entry.benefitsId ?? entry.employee.defaultBenefitsId;
        if (bId) benefitIds.add(bId);
      }

      const benefitsMap = new Map<
        string,
        {
          lineItems: {
            isDeduction: boolean;
            isHourly: boolean;
            hourlyRate: number | null;
            percentage: number | null;
          }[];
        }
      >();
      if (benefitIds.size > 0) {
        const benefitsRecords = await prisma.benefits.findMany({
          where: { id: { in: [...benefitIds] } },
          include: {
            lineItems: {
              select: { isDeduction: true, isHourly: true, hourlyRate: true, percentage: true },
            },
          },
        });
        for (const b of benefitsRecords) {
          benefitsMap.set(b.id, { lineItems: b.lineItems });
        }
      }

      const PAYROLL_TAX_RATE = 0.0765;
      let totalStHours = 0;
      let totalOtHours = 0;
      let totalDtHours = 0;
      let laborBaseCost = 0;
      let laborEmployerBenefits = 0;
      let laborPayrollTax = 0;
      let laborWorkersComp = 0;
      let totalHoursWorked = 0;

      for (const entry of timeEntries) {
        const rate = entry.payClassification?.hourlyRate ?? 0;
        const stHours = entry.standardTimeHours;
        const otHours = entry.overtimeHours;
        const dtHours = entry.doubleTimeHours;
        const ptoHours =
          entry.ptoVacationHours +
          entry.ptoHolidayHours +
          entry.ptoSickHours +
          entry.ptoPersonalHours;

        totalStHours += stHours;
        totalOtHours += otHours;
        totalDtHours += dtHours;
        totalHoursWorked += stHours + otHours + dtHours;

        const entryBaseCost = stHours * rate + otHours * rate * 1.5 + dtHours * rate * 2;
        laborBaseCost += entryBaseCost;
        laborPayrollTax += entryBaseCost * PAYROLL_TAX_RATE;
        laborWorkersComp += entryBaseCost * (entry.employee.workersCompRate ?? 0);

        const benefitId = entry.benefitsId ?? entry.employee.defaultBenefitsId;
        if (benefitId) {
          const benefits = benefitsMap.get(benefitId);
          if (benefits) {
            const benefitsAppliedToPto = entry.employee.benefitsAppliedToPto ?? false;
            for (const lineItem of benefits.lineItems) {
              if (lineItem.isDeduction) continue;
              const itemRate = lineItem.isHourly
                ? (lineItem.hourlyRate ?? 0)
                : (lineItem.percentage ?? 0);
              const { calculatedAmount } = calculateBenefitLineItemAmount({
                isHourly: lineItem.isHourly,
                rate: itemRate,
                hourlyRate: rate,
                stHours,
                otHours,
                dtHours,
                ptoHours,
                benefitsAppliedToPto,
              });
              laborEmployerBenefits += calculatedAmount;
            }
          }
        }
      }

      const laborFullyBurdenedCost =
        laborBaseCost + laborEmployerBenefits + laborPayrollTax + laborWorkersComp;
      const laborSpent = laborBaseCost;

      // Fetch all entry types
      const [
        materialEntries,
        rentalEntries,
        subcontractorEntries,
        toolsGeneralEntries,
        committedCosts,
        changeOrders,
        tmSheets,
        dailyLogs,
        billingEntries,
      ] = await Promise.all([
        prisma.materialEntry.findMany({
          where: { projectId: id },
          include: { employee: { select: { name: true, lastName: true } } },
          orderBy: { date: 'desc' },
        }),
        prisma.rentalEntry.findMany({
          where: { projectId: id },
          include: { employee: { select: { name: true, lastName: true } } },
          orderBy: { date: 'desc' },
        }),
        prisma.subcontractorEntry.findMany({
          where: { projectId: id },
          include: { employee: { select: { name: true, lastName: true } } },
        }),
        prisma.toolsGeneralExpenseEntry.findMany({
          where: { projectId: id },
          include: { employee: { select: { name: true, lastName: true } } },
          orderBy: { date: 'desc' },
        }),
        prisma.committedCostEntry.findMany({
          where: { projectId: id },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.changeOrderEntry.findMany({
          where: { projectId: id },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.tmSheet.findMany({
          where: { projectId: id },
          include: { employees: { select: { id: true } } },
          orderBy: { tmNumber: 'asc' },
        }),
        prisma.dailyLogEntry.findMany({
          where: { projectId: id },
          include: { employee: { select: { name: true, lastName: true } } },
          orderBy: { date: 'desc' },
        }),
        prisma.billingEntry.findMany({
          where: { projectId: id },
          orderBy: { dateBilled: 'desc' },
        }),
      ]);

      // Financial aggregates
      const materialSpent = materialEntries
        .filter((m) => m.isApprovedByAccountsPayable)
        .reduce((sum, m) => sum + m.amount, 0);
      const rentalSpent = rentalEntries.reduce((sum, r) => sum + r.amount, 0);
      const subcontractorSpent = subcontractorEntries.reduce((sum, s) => sum + s.amount, 0);
      const toolsGeneralSpent = toolsGeneralEntries.reduce((sum, t) => sum + t.amount, 0);
      const changeOrdersApproved = changeOrders
        .filter((co) => co.isApproved)
        .reduce((sum, co) => sum + (co.amount ?? 0), 0);
      const totalSpent =
        laborSpent + materialSpent + rentalSpent + subcontractorSpent + toolsGeneralSpent;

      const tmAmount = 0;
      const totalProjectAmount = (project.projectBidAmount ?? 0) + changeOrdersApproved + tmAmount;
      const laborTotal = (project.bidTotalHours ?? 0) * (project.bidAverageHourlyRate ?? 0);
      const currentAverageHourlyRate = totalHoursWorked > 0 ? laborSpent / totalHoursWorked : 0;
      const hoursRemaining = (project.bidTotalHours ?? 0) - totalHoursWorked;
      const actualBurdenedHourlyRate =
        totalHoursWorked > 0 ? laborFullyBurdenedCost / totalHoursWorked : 0;
      const adjustedHoursRemaining =
        actualBurdenedHourlyRate > 0
          ? (laborTotal - laborFullyBurdenedCost) / actualBurdenedHourlyRate
          : 0;

      const materialBudget = project.estimateMaterialAmount ?? 0;
      const subcontractorBudget = project.estimateSubcontractorAmount ?? 0;
      const rentalBudget = project.estimateRentalAmount ?? 0;
      const toolsGeneralBudget = project.estimateToolsGeneralAmount ?? 0;

      const bidAmountBilled = billingEntries.reduce((sum, b) => sum + b.amountBilled, 0);
      const bidAmountReceived = billingEntries.reduce((sum, b) => sum + (b.amountReceived ?? 0), 0);

      const pdfData: ProjectPdfData = {
        project: {
          name: project.name,
          jobNumber: project.jobNumber,
          customerName: project.customer.name,
          projectManager: project.projectManager?.name ?? null,
          estimator: project.estimator,
          siteAddress: project.siteAddress,
          billingAddress: project.billingAddress,
          startDate: project.startDate?.toISOString() ?? null,
          completionDeadline: project.completionDeadline?.toISOString() ?? null,
          dateAwarded: project.dateAwarded?.toISOString() ?? null,
          customerPoNumber: project.customerPoNumber,
          estimateNumber: project.estimateNumber,
          jobStatus: project.jobStatus,
          bidAmount: project.projectBidAmount,
          overhead: project.overhead,
          markup: project.markup,
          generalContractor: project.generalContractor,
          generalContractorJobNumber: project.generalContractorJobNumber,
          generalContractorOfficePhoneNumber: project.generalContractorOfficePhoneNumber,
          generalContractorProjectManager: project.generalContractorProjectManager,
          generalContractorProjectManagerCellNumber:
            project.generalContractorProjectManagerCellNumber,
          generalContractorSuperIntendent: project.generalContractorSuperIntendent,
          generalContractorSuperIntendentCellNumber:
            project.generalContractorSuperIntendentCellNumber,
        },
        laborSummary: {
          totalStHours,
          totalOtHours,
          totalDtHours,
          totalLaborCost: laborBaseCost,
        },
        laborEntries: timeEntries.map((e) => ({
          date: e.date.toISOString(),
          employeeName: getFullName(e.employee),
          stHours: e.standardTimeHours,
          otHours: e.overtimeHours,
          dtHours: e.doubleTimeHours,
          shift: e.shift,
        })),
        materialEntries: materialEntries.map((m) => ({
          date: m.date.toISOString(),
          employeeName: m.employee ? getFullName(m.employee) : null,
          vendor: m.vendor,
          amount: m.amount,
          poNumber: m.poNumber,
          description: m.description,
          isApproved: m.isApprovedByAccountsPayable,
        })),
        rentalEntries: rentalEntries.map((r) => ({
          date: r.date.toISOString(),
          employeeName: r.employee ? getFullName(r.employee) : null,
          vendor: r.vendor,
          amount: r.amount,
          poNumber: r.poNumber,
          description: r.description,
        })),
        subcontractorEntries: subcontractorEntries.map((s) => ({
          employeeName: s.employee ? getFullName(s.employee) : null,
          subcontractorName: s.subcontractorName,
          amount: s.amount,
          poNumber: s.poNumber,
          description: s.description,
        })),
        toolsGeneralEntries: toolsGeneralEntries.map((t) => ({
          date: t.date.toISOString(),
          employeeName: t.employee ? getFullName(t.employee) : null,
          vendor: t.vendor,
          amount: t.amount,
          poNumber: t.poNumber,
          description: t.description,
        })),
        committedCosts: committedCosts.map((cc) => ({
          vendorName: cc.vendorName,
          costType: cc.costType ?? '-',
          poNumber: cc.poNumber,
          poAmount: cc.poAmount ?? 0,
          poDate: cc.poDate?.toISOString() ?? null,
          amountInvoiced: cc.amountInvoiced ?? 0,
          retainagePercentage: cc.retainagePercentage,
          retainedAmount: cc.retainedAmount,
          description: cc.description,
        })),
        changeOrders: changeOrders.map((co) => ({
          description: co.description,
          amount: co.amount ?? 0,
          isApproved: co.isApproved,
          laborHours: co.laborHours,
          laborDollarValue: co.laborDollarValue,
          materialAmount: co.materialAmount,
          subcontractorAmount: co.subcontractorAmount,
          rentalAmount: co.rentalAmount,
          toolsGeneralAmount: co.toolsGeneralAmount,
          dateCompleted: co.dateCompleted?.toISOString() ?? null,
        })),
        tmSheetsSummary: tmSheets.map((tm) => ({
          tmNumber: tm.tmNumber,
          description: tm.description,
          employeeCount: tm.employees.length,
          status: tm.isDraft ? 'Draft' : tm.isComplete ? 'Complete' : 'Awaiting Signatures',
          createdAt: tm.createdAt.toISOString(),
        })),
        dailyLogsSummary: dailyLogs.map((dl) => ({
          date: dl.date.toISOString(),
          employeeName: getFullName(dl.employee),
          weatherConditions: dl.weather,
          temperature: dl.temperature,
          projectDelays: dl.projectDelays,
          notes: dl.notes,
        })),
        billingEntries: billingEntries.map((b) => ({
          dateBilled: b.dateBilled.toISOString(),
          amountBilled: b.amountBilled,
          dateReceived: b.dateReceived?.toISOString() ?? null,
          amountReceived: b.amountReceived,
          quickbooksInvoiceNumber: b.quickbooksInvoiceNumber,
          notes: b.notes,
        })),
        financialSummary: {
          bidAmount: project.projectBidAmount,
          totalProjectAmount,
          changeOrdersApproved,
          tmAmount,
          totalSpent,
          laborTotal,
          laborSpent,
          laborBaseCost,
          laborEmployerBenefits,
          laborPayrollTax,
          laborWorkersComp,
          laborFullyBurdenedCost,
          totalMaterial: materialSpent,
          materialBudget,
          totalRental: rentalSpent,
          rentalBudget,
          totalSubcontractor: subcontractorSpent,
          subcontractorBudget,
          totalToolsGeneral: toolsGeneralSpent,
          toolsGeneralBudget,
          totalChangeOrders: changeOrdersApproved,
          bidAmountBilled,
          bidAmountReceived,
          bidAverageHourlyRate: project.bidAverageHourlyRate,
          bidTotalHours: project.bidTotalHours,
          currentAverageHourlyRate,
          totalHoursWorked,
          hoursRemaining,
          actualBurdenedHourlyRate,
          adjustedHoursRemaining,
        },
        includeFinancials,
      };

      const pdfBuffer = await generateProjectPdf(pdfData);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="project-${project.jobNumber}.pdf"`,
      );
      res.send(pdfBuffer);
    } catch (error) {
      logger.error({ error }, 'Failed to generate project PDF');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
