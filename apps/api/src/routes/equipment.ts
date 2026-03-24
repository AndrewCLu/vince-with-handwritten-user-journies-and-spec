import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requirePermissions } from '../middleware/permissions.js';
import {
  createEquipmentSchema,
  updateEquipmentSchema,
  PERMISSIONS,
  type EquipmentResponse,
} from '@spectra/shared';

const router = Router();

/**
 * Maps a database equipment record to the API response format.
 */
function mapEquipment(entry: {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
}): EquipmentResponse {
  return {
    id: entry.id,
    name: entry.name,
    type: entry.type,
    description: entry.description,
    isActive: entry.isActive,
    createdAt: entry.createdAt.toISOString(),
  };
}

/**
 * GET /api/equipment
 * Returns all equipment records. Optionally filter by `isActive` query param.
 * Any authenticated user can access this endpoint.
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const isActiveParam = req.query.isActive as string | undefined;
    const where: { isActive?: boolean } = {};

    if (isActiveParam === 'true') {
      where.isActive = true;
    } else if (isActiveParam === 'false') {
      where.isActive = false;
    }

    const equipment = await prisma.equipment.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    res.json({ data: equipment.map(mapEquipment) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch equipment');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/equipment
 * Creates a new equipment record.
 * Requires `admin:manage` permission (admin permission).
 */
router.post(
  '/',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const parsed = createEquipmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const equipment = await prisma.equipment.create({
        data: {
          name: parsed.data.name,
          type: parsed.data.type ?? null,
          description: parsed.data.description ?? null,
        },
      });

      res.status(201).json({ data: mapEquipment(equipment) });
    } catch (error) {
      logger.error({ error }, 'Failed to create equipment');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/equipment/:id
 * Updates an existing equipment record.
 * Requires `admin:manage` permission (admin permission).
 */
router.put(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.equipment.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Equipment not found' });
        return;
      }

      const parsed = updateEquipmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const updateData: Record<string, unknown> = {};
      if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
      if (parsed.data.type !== undefined) updateData.type = parsed.data.type;
      if (parsed.data.description !== undefined) updateData.description = parsed.data.description;
      if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;

      const equipment = await prisma.equipment.update({
        where: { id },
        data: updateData,
      });

      res.json({ data: mapEquipment(equipment) });
    } catch (error) {
      logger.error({ error }, 'Failed to update equipment');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/equipment/:id
 * Soft-deletes an equipment record by setting `isActive = false`.
 * Requires `admin:manage` permission (admin permission).
 */
router.delete(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.equipment.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Equipment not found' });
        return;
      }

      await prisma.equipment.update({
        where: { id },
        data: { isActive: false },
      });

      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete equipment');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
