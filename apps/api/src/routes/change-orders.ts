import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requirePermissions } from '../middleware/permissions.js';
import {
  createChangeOrderSchema,
  updateChangeOrderSchema,
  PERMISSIONS,
  type ChangeOrderResponse,
} from '@spectra/shared';

const router = Router();

/**
 * Maps a database change order entry to the API response format.
 */
function mapChangeOrder(entry: {
  id: string;
  projectId: number;
  amount: number | null;
  isApproved: boolean;
  laborHours: number | null;
  laborDollarValue: number | null;
  averageHourlyRate: number | null;
  materialAmount: number | null;
  subcontractorAmount: number | null;
  rentalAmount: number | null;
  toolsGeneralAmount: number | null;
  description: string | null;
  dateCompleted: Date | null;
  createdAt: Date;
}): ChangeOrderResponse {
  return {
    id: entry.id,
    projectId: entry.projectId,
    amount: entry.amount,
    isApproved: entry.isApproved,
    laborHours: entry.laborHours,
    laborDollarValue: entry.laborDollarValue,
    averageHourlyRate: entry.averageHourlyRate,
    materialAmount: entry.materialAmount,
    subcontractorAmount: entry.subcontractorAmount,
    rentalAmount: entry.rentalAmount,
    toolsGeneralAmount: entry.toolsGeneralAmount,
    description: entry.description,
    dateCompleted: entry.dateCompleted?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
  };
}

/**
 * GET /api/change-orders
 * Returns change orders filtered by projectId query param.
 * Permission: projects:manager
 */
router.get(
  '/',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const projectId = parseInt(req.query.projectId as string);
      if (isNaN(projectId)) {
        res.status(400).json({ error: 'projectId query parameter is required' });
        return;
      }

      const entries = await prisma.changeOrderEntry.findMany({
        where: { projectId },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ data: entries.map(mapChangeOrder) });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch change orders');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/change-orders
 * Creates a new change order.
 * Permission: projects:manager
 */
router.post(
  '/',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const parsed = createChangeOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const { dateCompleted, ...rest } = parsed.data;

      const entry = await prisma.changeOrderEntry.create({
        data: {
          ...rest,
          dateCompleted: dateCompleted ? new Date(dateCompleted) : null,
        },
      });

      res.status(201).json({ data: mapChangeOrder(entry) });
    } catch (error) {
      logger.error({ error }, 'Failed to create change order');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/change-orders/:id
 * Edits a change order.
 * Permission: projects:manager
 */
router.put(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.changeOrderEntry.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Change order not found' });
        return;
      }

      const parsed = updateChangeOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const { dateCompleted, ...rest } = parsed.data;
      const updateData: Record<string, unknown> = { ...rest };
      if (dateCompleted !== undefined) {
        updateData.dateCompleted = dateCompleted ? new Date(dateCompleted) : null;
      }

      const entry = await prisma.changeOrderEntry.update({
        where: { id },
        data: updateData,
      });

      res.json({ data: mapChangeOrder(entry) });
    } catch (error) {
      logger.error({ error }, 'Failed to update change order');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/change-orders/:id
 * Deletes a change order.
 * Permission: projects:manager
 */
router.delete(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.changeOrderEntry.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Change order not found' });
        return;
      }

      await prisma.changeOrderEntry.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete change order');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
