import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getEmployeePermissions, isWorkspaceOwner } from '../middleware/permissions.js';
import {
  createExpenseCategorySchema,
  updateExpenseCategorySchema,
  PERMISSIONS,
  type ExpenseCategoryResponse,
} from '@spectra/shared';

const router = Router();

function mapCategory(cat: {
  id: string;
  name: string;
  entryType: string | null;
  isSystem: boolean;
  sortOrder: number;
}): ExpenseCategoryResponse {
  return {
    id: cat.id,
    name: cat.name,
    entryType: cat.entryType,
    isSystem: cat.isSystem,
    sortOrder: cat.sortOrder,
  };
}

const SYSTEM_CATEGORIES = [
  { name: 'Material', entryType: 'material', sortOrder: 1 },
  { name: 'Rental', entryType: 'rental', sortOrder: 2 },
  { name: 'Subcontractor', entryType: 'subcontractor', sortOrder: 3 },
  { name: 'Tools & General', entryType: 'tools_general', sortOrder: 4 },
];

/**
 * Ensures system categories exist in the database.
 * Called on first fetch — creates any missing system categories.
 */
async function ensureSystemCategories() {
  const existing = await prisma.expenseCategory.findMany({
    where: { isSystem: true },
    select: { entryType: true },
  });
  const existingTypes = new Set(existing.map((c) => c.entryType));

  const missing = SYSTEM_CATEGORIES.filter((c) => !existingTypes.has(c.entryType));
  if (missing.length > 0) {
    await prisma.expenseCategory.createMany({
      data: missing.map((c) => ({ ...c, isSystem: true })),
    });
  }
}

/**
 * GET /api/expense-categories
 * Returns all expense categories ordered by sortOrder.
 */
router.get('/', requireAuth, async (_req, res) => {
  try {
    await ensureSystemCategories();
    const categories = await prisma.expenseCategory.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ data: categories.map(mapCategory) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch expense categories');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/expense-categories
 * Creates a custom expense category. Admin only.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user.employeeId;
    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    if (!perms.has(PERMISSIONS.ADMIN_MANAGE_USERS) && !ownerBypass) {
      res.status(403).json({ error: 'Admin permission required' });
      return;
    }

    const parsed = createExpenseCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    // Get next sort order
    const maxSort = await prisma.expenseCategory.aggregate({ _max: { sortOrder: true } });
    const nextSort = (maxSort._max.sortOrder ?? 0) + 1;

    const category = await prisma.expenseCategory.create({
      data: {
        name: parsed.data.name,
        entryType: null,
        isSystem: false,
        sortOrder: nextSort,
      },
    });

    res.status(201).json({ data: mapCategory(category) });
  } catch (error) {
    logger.error({ error }, 'Failed to create expense category');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/expense-categories/:id
 * Updates a custom expense category. Admin only. System categories cannot be edited.
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user.employeeId;
    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    if (!perms.has(PERMISSIONS.ADMIN_MANAGE_USERS) && !ownerBypass) {
      res.status(403).json({ error: 'Admin permission required' });
      return;
    }

    const existing = await prisma.expenseCategory.findUnique({
      where: { id: req.params.id as string },
    });
    if (!existing) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    if (existing.isSystem) {
      res.status(400).json({ error: 'System categories cannot be modified' });
      return;
    }

    const parsed = updateExpenseCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const updated = await prisma.expenseCategory.update({
      where: { id: req.params.id as string },
      data: parsed.data,
    });

    res.json({ data: mapCategory(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to update expense category');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/expense-categories/:id
 * Deletes a custom expense category. Admin only. System categories cannot be deleted.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user.employeeId;
    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    if (!perms.has(PERMISSIONS.ADMIN_MANAGE_USERS) && !ownerBypass) {
      res.status(403).json({ error: 'Admin permission required' });
      return;
    }

    const existing = await prisma.expenseCategory.findUnique({
      where: { id: req.params.id as string },
    });
    if (!existing) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    if (existing.isSystem) {
      res.status(400).json({ error: 'System categories cannot be deleted' });
      return;
    }

    // Null out references on material entries before deleting
    await prisma.materialEntry.updateMany({
      where: { expenseCategoryId: req.params.id as string },
      data: { expenseCategoryId: null },
    });

    await prisma.expenseCategory.delete({ where: { id: req.params.id as string } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete expense category');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
