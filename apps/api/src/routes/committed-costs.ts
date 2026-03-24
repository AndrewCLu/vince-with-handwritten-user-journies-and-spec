import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAnyPermission } from '../middleware/permissions.js';
import {
  createCommittedCostSchema,
  updateCommittedCostSchema,
  PERMISSIONS,
  type CommittedCostResponse,
} from '@spectra/shared';

const router = Router();

const viewPermissions = [PERMISSIONS.AP_VIEW];
const managePermissions = [PERMISSIONS.AP_MANAGE_COSTS];

/**
 * Maps a database committed cost entry to the API response format.
 */
function mapCommittedCost(entry: any): CommittedCostResponse {
  return {
    id: entry.id,
    projectId: entry.projectId,
    vendorName: entry.vendorName,
    description: entry.description,
    costType: entry.costType,
    poNumber: entry.poNumber,
    poAmount: entry.poAmount,
    amountInvoiced: entry.amountInvoiced,
    poDate: entry.poDate?.toISOString() ?? null,
    w9Url: entry.w9Url,
    coiUrl: entry.coiUrl,
    subcontractorAgreementUrl: entry.subcontractorAgreementUrl,
    retainagePercentage: entry.retainagePercentage,
    retainedAmount: entry.retainedAmount,
    invoices: entry.invoices.map((inv: any) => ({
      id: inv.id,
      committedCostEntryId: inv.committedCostEntryId,
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate.toISOString(),
      invoiceAmount: inv.invoiceAmount,
      invoiceUrl: inv.invoiceUrl,
      isPaid: inv.isPaid,
      paidAmount: inv.paidAmount,
      paidDate: inv.paidDate?.toISOString() ?? null,
      invoiceDueDate: inv.invoiceDueDate?.toISOString() ?? null,
      createdAt: inv.createdAt.toISOString(),
    })),
    createdAt: entry.createdAt.toISOString(),
  };
}

/**
 * GET /api/committed-costs
 * Returns committed costs filtered by projectId query param.
 * Permission: ap:view
 */
router.get('/', requireAuth, requireAnyPermission(viewPermissions), async (req, res) => {
  try {
    const projectId = parseInt(req.query.projectId as string);
    if (isNaN(projectId)) {
      res.status(400).json({ error: 'projectId query parameter is required' });
      return;
    }

    const entries = await prisma.committedCostEntry.findMany({
      where: { projectId },
      include: { invoices: true },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ data: entries.map(mapCommittedCost) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch committed costs');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/committed-costs
 * Creates a committed cost entry with optional vendor invoices.
 * Permission: ap:manage_costs
 */
router.post('/', requireAuth, requireAnyPermission(managePermissions), async (req, res) => {
  try {
    const parsed = createCommittedCostSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { invoices, poDate, ...rest } = parsed.data;

    const entry = await prisma.committedCostEntry.create({
      data: {
        ...rest,
        poDate: poDate ? new Date(poDate) : null,
        invoices: invoices?.length
          ? {
              create: invoices.map((inv) => ({
                invoiceNumber: inv.invoiceNumber,
                invoiceDate: new Date(inv.invoiceDate),
                invoiceAmount: inv.invoiceAmount,
                invoiceUrl: inv.invoiceUrl ?? null,
                isPaid: inv.isPaid,
                paidAmount: inv.paidAmount ?? null,
                paidDate: inv.paidDate ? new Date(inv.paidDate) : null,
                invoiceDueDate: inv.invoiceDueDate ? new Date(inv.invoiceDueDate) : null,
              })),
            }
          : undefined,
      },
      include: { invoices: true },
    });

    res.status(201).json({ data: mapCommittedCost(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to create committed cost');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/committed-costs/:id
 * Edits a committed cost entry.
 * Permission: ap:manage_costs
 */
router.put('/:id', requireAuth, requireAnyPermission(managePermissions), async (req, res) => {
  try {
    const id = req.params.id as string;

    const existing = await prisma.committedCostEntry.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Committed cost entry not found' });
      return;
    }

    const parsed = updateCommittedCostSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { invoices, poDate, ...rest } = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      if (invoices !== undefined) {
        await tx.vendorInvoice.deleteMany({ where: { committedCostEntryId: id } });
        if (invoices.length > 0) {
          await tx.vendorInvoice.createMany({
            data: invoices.map((inv) => ({
              committedCostEntryId: id,
              invoiceNumber: inv.invoiceNumber,
              invoiceDate: new Date(inv.invoiceDate),
              invoiceAmount: inv.invoiceAmount,
              invoiceUrl: inv.invoiceUrl ?? null,
              isPaid: inv.isPaid,
              paidAmount: inv.paidAmount ?? null,
              paidDate: inv.paidDate ? new Date(inv.paidDate) : null,
              invoiceDueDate: inv.invoiceDueDate ? new Date(inv.invoiceDueDate) : null,
            })),
          });
        }
      }

      const updateData: Record<string, unknown> = { ...rest };
      if (poDate !== undefined) updateData.poDate = poDate ? new Date(poDate) : null;

      return tx.committedCostEntry.update({
        where: { id },
        data: updateData,
        include: { invoices: true },
      });
    });

    res.json({ data: mapCommittedCost(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to update committed cost');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/committed-costs/:id
 * Deletes a committed cost entry.
 * Permission: ap:manage_costs
 */
router.delete('/:id', requireAuth, requireAnyPermission(managePermissions), async (req, res) => {
  try {
    const id = req.params.id as string;

    const existing = await prisma.committedCostEntry.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Committed cost entry not found' });
      return;
    }

    await prisma.committedCostEntry.delete({ where: { id } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete committed cost');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
