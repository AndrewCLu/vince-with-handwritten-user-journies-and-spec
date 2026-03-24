import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAnyPermission } from '../middleware/permissions.js';
import {
  createBillingEntrySchema,
  updateBillingEntrySchema,
  PERMISSIONS,
  BillingStage,
  type BillingEntryResponse,
  type BillingEventItem,
} from '@spectra/shared';

const router = Router();

const viewPermissions = [PERMISSIONS.AR_VIEW];
const managePermissions = [PERMISSIONS.AR_MANAGE_BILLING];

/**
 * Maps a database billing entry to the API response format.
 */
function mapBillingEntry(entry: {
  id: string;
  projectId: number;
  stage: string;
  amountBilled: number;
  amountReceived: number | null;
  dateBilled: Date;
  dateReceived: Date | null;
  quickbooksInvoiceNumber: string | null;
  notes: string | null;
  createdAt: Date;
}): BillingEntryResponse {
  return {
    id: entry.id,
    projectId: entry.projectId,
    stage: entry.stage as BillingEntryResponse['stage'],
    amountBilled: entry.amountBilled,
    amountReceived: entry.amountReceived,
    dateBilled: entry.dateBilled.toISOString(),
    dateReceived: entry.dateReceived?.toISOString() ?? null,
    quickbooksInvoiceNumber: entry.quickbooksInvoiceNumber,
    notes: entry.notes,
    createdAt: entry.createdAt.toISOString(),
  };
}

/**
 * Clamps a day-of-month to the actual last day of the given month.
 * e.g. day 31 in February 2026 → 28.
 */
function clampDay(year: number, month: number, day: number): number {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return Math.min(day, lastDay);
}

/**
 * GET /api/billing/events
 * Returns upcoming billing events (pencil copy and invoice due dates)
 * for all active projects with recurring billing.
 * Looks ahead 3 months from today. Excludes events that already have
 * a matching billing entry. Overdue events are flagged and sorted first.
 * Permission: projects:manager or accounts_receivable
 */
router.get('/events', requireAuth, requireAnyPermission(viewPermissions), async (_req, res) => {
  try {
    const projects = await prisma.project.findMany({
      where: { isRecurringBilling: true, isCompleted: false },
      include: {
        customer: { select: { id: true, name: true } },
        billingEntries: { select: { stage: true, dateBilled: true } },
      },
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const events: BillingEventItem[] = [];

    for (const project of projects) {
      const stages: {
        stage: typeof BillingStage.PENCIL_COPY | typeof BillingStage.FINAL_INVOICE;
        dayOfMonth: number;
      }[] = [];
      if (project.pencilCopyMonthlyDate != null) {
        stages.push({ stage: BillingStage.PENCIL_COPY, dayOfMonth: project.pencilCopyMonthlyDate });
      }
      if (project.invoiceMonthlyDate != null) {
        stages.push({ stage: BillingStage.FINAL_INVOICE, dayOfMonth: project.invoiceMonthlyDate });
      }

      for (const { stage, dayOfMonth } of stages) {
        // Look at current month + next 2 months
        for (let offset = 0; offset < 3; offset++) {
          const targetMonth = new Date(today.getFullYear(), today.getMonth() + offset, 1);
          const year = targetMonth.getFullYear();
          const month = targetMonth.getMonth();
          const clampedDay = clampDay(year, month, dayOfMonth);
          const dueDate = new Date(year, month, clampedDay);

          // Check if a billing entry already exists for this project/stage/month
          const alreadyExists = project.billingEntries.some((entry) => {
            if (entry.stage !== stage) return false;
            const entryDate = new Date(entry.dateBilled);
            return entryDate.getFullYear() === year && entryDate.getMonth() === month;
          });

          if (alreadyExists) continue;

          const isOverdue = dueDate < today;

          events.push({
            projectId: project.id,
            projectName: project.name,
            jobNumber: project.jobNumber,
            customerName: project.customer.name,
            customerId: project.customer.id,
            stage,
            dueDate: dueDate.toISOString(),
            isOverdue,
          });
        }
      }
    }

    // Sort: overdue first, then by date ascending
    events.sort((a, b) => {
      if (a.isOverdue && !b.isOverdue) return -1;
      if (!a.isOverdue && b.isOverdue) return 1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });

    res.json({ events });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch billing events');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/billing
 * Returns billing entries filtered by projectId query param.
 * Permission: projects:manager or accounts_receivable
 */
router.get('/', requireAuth, requireAnyPermission(viewPermissions), async (req, res) => {
  try {
    const projectId = parseInt(req.query.projectId as string);
    if (isNaN(projectId)) {
      res.status(400).json({ error: 'projectId query parameter is required' });
      return;
    }

    const stage = req.query.stage as string | undefined;
    const where: Record<string, unknown> = { projectId };
    if (stage === 'PENCIL_COPY' || stage === 'FINAL_INVOICE') {
      where.stage = stage;
    }

    const entries = await prisma.billingEntry.findMany({
      where,
      orderBy: { dateBilled: 'desc' },
    });

    res.json({ data: entries.map(mapBillingEntry) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch billing entries');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/billing
 * Creates a new billing entry.
 * Permission: ar:manage_billing
 */
router.post('/', requireAuth, requireAnyPermission(managePermissions), async (req, res) => {
  try {
    const parsed = createBillingEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { dateBilled, dateReceived, ...rest } = parsed.data;

    const entry = await prisma.billingEntry.create({
      data: {
        ...rest,
        dateBilled: new Date(dateBilled),
        dateReceived: dateReceived ? new Date(dateReceived) : null,
      },
    });

    res.status(201).json({ data: mapBillingEntry(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to create billing entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/billing/:id
 * Edits a billing entry.
 * Permission: ar:manage_billing
 */
router.put('/:id', requireAuth, requireAnyPermission(managePermissions), async (req, res) => {
  try {
    const id = req.params.id as string;

    const existing = await prisma.billingEntry.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Billing entry not found' });
      return;
    }

    const parsed = updateBillingEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { dateBilled, dateReceived, ...rest } = parsed.data;
    const updateData: Record<string, unknown> = { ...rest };
    if (dateBilled !== undefined) updateData.dateBilled = new Date(dateBilled);
    if (dateReceived !== undefined)
      updateData.dateReceived = dateReceived ? new Date(dateReceived) : null;

    const entry = await prisma.billingEntry.update({
      where: { id },
      data: updateData,
    });

    res.json({ data: mapBillingEntry(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to update billing entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/billing/:id
 * Deletes a billing entry.
 * Permission: ar:manage_billing
 */
router.delete('/:id', requireAuth, requireAnyPermission(managePermissions), async (req, res) => {
  try {
    const id = req.params.id as string;

    const existing = await prisma.billingEntry.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Billing entry not found' });
      return;
    }

    await prisma.billingEntry.delete({ where: { id } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete billing entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
