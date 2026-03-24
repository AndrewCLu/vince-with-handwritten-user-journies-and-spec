import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { archiveLinkedAlerts, archiveLinkedAlertsBulk } from '../lib/alerts.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getEmployeePermissions, isWorkspaceOwner } from '../middleware/permissions.js';
import {
  createMaterialEntrySchema,
  updateMaterialEntrySchema,
  bulkApproveMaterialEntriesSchema,
  PERMISSIONS,
  type MaterialEntryResponse,
  type BulkApproveMaterialEntriesResponse,
  getFullName,
} from '@spectra/shared';

const router = Router();

/**
 * Maps a database material entry to the API response format.
 */
function mapMaterialEntry(entry: any): MaterialEntryResponse {
  return {
    id: entry.id,
    projectId: entry.projectId ?? null,
    projectName: entry.project?.name ?? null,
    projectJobNumber: entry.project?.jobNumber ?? null,
    employeeId: entry.employeeId ?? null,
    employeeName: entry.employee ? getFullName(entry.employee) : null,
    employeeFirstName: entry.employee?.name ?? null,
    employeeLastName: entry.employee?.lastName ?? null,
    receiptUrl: entry.receiptUrl,
    date: entry.date.toISOString(),
    vendor: entry.vendor,
    amount: entry.amount,
    poNumber: entry.poNumber,
    description: entry.description ?? null,
    committedCostEntryId: entry.committedCostEntryId ?? null,
    expenseCategoryId: entry.expenseCategoryId ?? null,
    expenseCategoryName: entry.expenseCategory?.name ?? null,
    isDraft: entry.isDraft,
    isSentToAccountsPayable: entry.isSentToAccountsPayable,
    isApprovedByAccountsPayable: entry.isApprovedByAccountsPayable,
    createdAt: entry.createdAt.toISOString(),
  };
}

type AmountImpact = {
  committedCostEntryId: string | null;
  amount: number;
};

type CommittedCostDbClient = Pick<typeof prisma, 'committedCostEntry'>;

/**
 * Returns the committed-cost amount impact for a material entry.
 * Only approved entries linked to a committed cost should affect amountInvoiced.
 */
function getMaterialAmountImpact(entry: {
  committedCostEntryId: string | null;
  isApprovedByAccountsPayable: boolean;
  amount: number;
}): AmountImpact {
  if (!entry.isApprovedByAccountsPayable || !entry.committedCostEntryId) {
    return { committedCostEntryId: null, amount: 0 };
  }
  return { committedCostEntryId: entry.committedCostEntryId, amount: entry.amount };
}

/**
 * Applies a delta to committed cost amountInvoiced.
 * amountInvoiced is treated as 0 when currently null.
 */
async function applyCommittedCostInvoicedDelta(
  db: CommittedCostDbClient,
  committedCostEntryId: string | null,
  delta: number,
): Promise<void> {
  if (!committedCostEntryId || delta === 0) return;

  const committedCost = await db.committedCostEntry.findUnique({
    where: { id: committedCostEntryId },
    select: { amountInvoiced: true },
  });

  if (!committedCost) {
    logger.warn(
      { committedCostEntryId },
      'Committed cost entry not found while applying invoiced delta',
    );
    return;
  }

  const nextAmount = Math.max(
    0,
    Math.round(((committedCost.amountInvoiced ?? 0) + delta) * 100) / 100,
  );
  await db.committedCostEntry.update({
    where: { id: committedCostEntryId },
    data: { amountInvoiced: nextAmount },
  });
}

/**
 * Validates that the committed cost exists and belongs to the entry's project.
 */
async function validateCommittedCostLink(
  projectId: number | null,
  committedCostEntryId: string,
): Promise<string | null> {
  if (projectId === null) {
    return 'Cannot link a committed cost entry without a project';
  }
  const committedCost = await prisma.committedCostEntry.findUnique({
    where: { id: committedCostEntryId },
    select: { projectId: true },
  });
  if (!committedCost) return 'Committed cost entry not found';
  if (committedCost.projectId !== projectId) {
    return 'Committed cost entry must belong to the same project';
  }
  return null;
}

/**
 * Checks if the user can access/modify a material entry.
 */
async function canAccessMaterialEntry(
  authReq: AuthenticatedRequest,
  createdByUserId: string,
  employeeId: number | null,
): Promise<{ isCreator: boolean; isSupervisor: boolean; isAccountsPayable: boolean }> {
  const isCreator = authReq.user.id === createdByUserId;

  let isSupervisor = false;
  if (authReq.user.employeeId && employeeId) {
    const entryEmployee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { supervisorId: true },
    });
    if (entryEmployee?.supervisorId === authReq.user.employeeId) {
      isSupervisor = true;
    }
  }

  let isAccountsPayable = false;
  if (authReq.user.employeeId) {
    const perms = await getEmployeePermissions(authReq.user.employeeId);
    const ownerBypass = await isWorkspaceOwner(authReq.user.employeeId);
    isAccountsPayable = perms.has(PERMISSIONS.AP_APPROVE_EXPENSES) || ownerBypass;
  }

  return { isCreator, isSupervisor, isAccountsPayable };
}

/**
 * GET /api/material-entries
 * Returns material entries: own, subordinate, or all if accounts_payable permission.
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user.employeeId;

    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    const isAccountsPayable = perms.has(PERMISSIONS.AP_APPROVE_EXPENSES) || ownerBypass;

    const whereClause: Record<string, unknown> = {};

    if (isAccountsPayable) {
      // Can see all material entries
    } else {
      const subordinates = await prisma.employee.findMany({
        where: { supervisorId: employeeId },
        select: { id: true },
      });
      const subordinateIds = subordinates.map((s) => s.id);

      whereClause.OR = [
        { createdByUserId: authReq.user.id },
        { employeeId: { in: subordinateIds } },
      ];
    }

    const projectIdParam = parseInt(req.query.projectId as string);
    if (!isNaN(projectIdParam)) {
      whereClause.projectId = projectIdParam;
    }

    // By default, exclude drafts unless includeDrafts=true
    const includeDrafts = req.query.includeDrafts === 'true';
    if (!includeDrafts) {
      whereClause.isDraft = false;
    }

    const employeeIdParam = parseInt(req.query.employeeId as string);
    if (!isNaN(employeeIdParam)) {
      whereClause.employeeId = employeeIdParam;
    }

    const vendorParam = req.query.vendor as string;
    if (vendorParam) {
      whereClause.vendor = { contains: vendorParam, mode: 'insensitive' };
    }

    const startDateParam = req.query.startDate as string;
    const endDateParam = req.query.endDate as string;
    if (startDateParam || endDateParam) {
      const dateFilter: Record<string, Date> = {};
      if (startDateParam) dateFilter.gte = new Date(startDateParam);
      if (endDateParam) {
        const end = new Date(endDateParam);
        end.setUTCHours(23, 59, 59, 999);
        dateFilter.lte = end;
      }
      whereClause.date = dateFilter;
    }

    const sortBy = req.query.sortBy as string;
    const orderBy =
      sortBy === 'createdAt' ? { createdAt: 'desc' as const } : { date: 'desc' as const };

    const entries = await prisma.materialEntry.findMany({
      where: whereClause,
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
        expenseCategory: { select: { name: true } },
      },
      orderBy,
    });

    res.json({ data: entries.map(mapMaterialEntry) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch material entries');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/material-entries/:id
 * Returns a single material entry by ID.
 * Accessible by the creator, their supervisor, or accounts_payable users.
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.materialEntry.findUnique({
      where: { id },
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
        expenseCategory: { select: { name: true } },
      },
    });

    if (!entry) {
      res.status(404).json({ error: 'Material entry not found' });
      return;
    }

    const access = await canAccessMaterialEntry(authReq, entry.createdByUserId, entry.employeeId);
    if (!access.isCreator && !access.isSupervisor && !access.isAccountsPayable) {
      res.status(403).json({ error: 'You do not have permission to view this material entry' });
      return;
    }

    res.json({ data: mapMaterialEntry(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch material entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/material-entries
 * Creates a new material entry.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const parsed = createMaterialEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const isDraft = parsed.data.isDraft ?? false;
    if (parsed.data.committedCostEntryId) {
      const linkError = await validateCommittedCostLink(
        parsed.data.projectId ?? null,
        parsed.data.committedCostEntryId,
      );
      if (linkError) {
        res.status(400).json({ error: linkError });
        return;
      }
    }

    const entry = await prisma.materialEntry.create({
      data: {
        projectId: parsed.data.projectId ?? null,
        employeeId: parsed.data.employeeId ?? null,
        receiptUrl: parsed.data.receiptUrl ?? null,
        date: new Date(parsed.data.date + 'T12:00:00Z'),
        vendor: parsed.data.vendor,
        amount: parsed.data.amount,
        poNumber: parsed.data.poNumber ?? null,
        description: parsed.data.description ?? null,
        committedCostEntryId: parsed.data.committedCostEntryId ?? null,
        expenseCategoryId: parsed.data.expenseCategoryId ?? null,
        isDraft,
        isSentToAccountsPayable: !isDraft,
        createdByUserId: authReq.user.id,
      },
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
        expenseCategory: { select: { name: true } },
      },
    });

    res.status(201).json({ data: mapMaterialEntry(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to create material entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/material-entries/:id
 * Edits a material entry. Creator, supervisor, or accounts_payable.
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.materialEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Material entry not found' });
      return;
    }

    const access = await canAccessMaterialEntry(authReq, entry.createdByUserId, entry.employeeId);
    if (!access.isCreator && !access.isSupervisor && !access.isAccountsPayable) {
      res.status(403).json({ error: 'You do not have permission to edit this material entry' });
      return;
    }

    // After AP approval, only elevated users (PM/Payroll/Admin) can edit
    if (entry.isApprovedByAccountsPayable && access.isCreator && !access.isAccountsPayable) {
      const perms = await getEmployeePermissions(authReq.user.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user.employeeId!);
      const hasElevatedPermission =
        perms.has(PERMISSIONS.PROJECTS_CREATE_EDIT) ||
        perms.has(PERMISSIONS.PAYROLL_VIEW) ||
        ownerBypass;
      if (!hasElevatedPermission) {
        res.status(403).json({ error: 'You cannot edit expenses after they have been approved' });
        return;
      }
    }

    const parsed = updateMaterialEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const targetProjectId =
      parsed.data.projectId !== undefined ? (parsed.data.projectId ?? null) : entry.projectId;
    const targetCommittedCostEntryId =
      parsed.data.committedCostEntryId !== undefined
        ? parsed.data.committedCostEntryId
        : entry.committedCostEntryId;

    if (targetCommittedCostEntryId) {
      const linkError = await validateCommittedCostLink(
        targetProjectId,
        targetCommittedCostEntryId,
      );
      if (linkError) {
        res.status(400).json({ error: linkError });
        return;
      }
    }

    const previousImpact = getMaterialAmountImpact(entry);

    const { date, ...rest } = parsed.data;
    const updateData: Record<string, unknown> = { ...rest };
    if (date !== undefined) updateData.date = new Date(date + 'T12:00:00Z');

    // When finalizing a draft, automatically send to accounts payable
    if (parsed.data.isDraft === false && entry.isDraft) {
      updateData.isSentToAccountsPayable = true;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextEntry = await tx.materialEntry.update({
        where: { id },
        data: updateData,
        include: {
          project: { select: { name: true, jobNumber: true } },
          employee: { select: { name: true, lastName: true } },
        },
      });

      const nextImpact = getMaterialAmountImpact(nextEntry);

      if (
        previousImpact.committedCostEntryId &&
        previousImpact.committedCostEntryId === nextImpact.committedCostEntryId
      ) {
        await applyCommittedCostInvoicedDelta(
          tx,
          previousImpact.committedCostEntryId,
          nextImpact.amount - previousImpact.amount,
        );
      } else {
        await applyCommittedCostInvoicedDelta(
          tx,
          previousImpact.committedCostEntryId,
          -previousImpact.amount,
        );
        await applyCommittedCostInvoicedDelta(
          tx,
          nextImpact.committedCostEntryId,
          nextImpact.amount,
        );
      }

      return nextEntry;
    });

    res.json({ data: mapMaterialEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to update material entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/material-entries/:id
 * Deletes a material entry. Creator, supervisor, or accounts_payable.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.materialEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Material entry not found' });
      return;
    }

    const access = await canAccessMaterialEntry(authReq, entry.createdByUserId, entry.employeeId);
    if (!access.isCreator && !access.isSupervisor && !access.isAccountsPayable) {
      res.status(403).json({ error: 'You do not have permission to delete this material entry' });
      return;
    }

    const impact = getMaterialAmountImpact(entry);

    await prisma.$transaction(async (tx) => {
      await tx.materialEntry.delete({ where: { id } });
      await applyCommittedCostInvoicedDelta(tx, impact.committedCostEntryId, -impact.amount);
    });

    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete material entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/material-entries/:id/ready-for-approval
 * Marks a material entry as sent to accounts payable. Only the creator can do this.
 */
router.post('/:id/ready-for-approval', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.materialEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Material entry not found' });
      return;
    }

    if (entry.createdByUserId !== authReq.user.id) {
      res
        .status(403)
        .json({ error: 'Only the creator can submit this material entry for approval' });
      return;
    }

    if (entry.isSentToAccountsPayable) {
      res.status(400).json({ error: 'Material entry is already sent for approval' });
      return;
    }

    const updated = await prisma.materialEntry.update({
      where: { id },
      data: { isSentToAccountsPayable: true },
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
        expenseCategory: { select: { name: true } },
      },
    });

    res.json({ data: mapMaterialEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to mark material entry as ready for approval');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/material-entries/bulk-approve
 * Approves multiple material entries at once. Supervisor or accounts_payable.
 * Accepts { ids: string[] } and returns { approvedCount, errors }.
 */
router.post('/bulk-approve', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const parsed = bulkApproveMaterialEntriesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { ids } = parsed.data;
    const employeeId = authReq.user.employeeId;

    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    const isAccountsPayable = perms.has(PERMISSIONS.AP_APPROVE_EXPENSES) || ownerBypass;

    const entries = await prisma.materialEntry.findMany({
      where: { id: { in: ids } },
      include: { employee: { select: { supervisorId: true } } },
    });

    const entryMap = new Map(entries.map((e) => [e.id, e]));

    const errors: { id: string; error: string }[] = [];
    const validIds: string[] = [];

    for (const id of ids) {
      const entry = entryMap.get(id);
      if (!entry) {
        errors.push({ id, error: 'Material entry not found' });
        continue;
      }
      if (!entry.isSentToAccountsPayable) {
        errors.push({ id, error: 'Material entry must be sent for approval first' });
        continue;
      }
      if (entry.isApprovedByAccountsPayable) {
        errors.push({ id, error: 'Material entry is already approved' });
        continue;
      }

      const isSupervisor = !!entry.employeeId && entry.employee?.supervisorId === employeeId;

      if (!isSupervisor && !isAccountsPayable) {
        errors.push({ id, error: 'You do not have permission to approve this material entry' });
        continue;
      }

      validIds.push(id);
    }

    if (validIds.length > 0) {
      await prisma.$transaction(async (tx) => {
        for (const id of validIds) {
          const entry = entryMap.get(id)!;
          await tx.materialEntry.update({
            where: { id },
            data: { isApprovedByAccountsPayable: true },
          });

          // Apply committed cost impact
          if (entry.committedCostEntryId) {
            await applyCommittedCostInvoicedDelta(tx, entry.committedCostEntryId, entry.amount);
          }
        }
      });

      // Auto-dismiss linked alerts for all approved entries
      await archiveLinkedAlertsBulk(validIds);
    }

    const result: BulkApproveMaterialEntriesResponse = {
      approvedCount: validIds.length,
      errors,
    };

    res.json({ data: result });
  } catch (error) {
    logger.error({ error }, 'Failed to bulk approve material entries');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/material-entries/:id/approve
 * Approves a material entry. Supervisor or accounts_payable.
 */
router.post('/:id/approve', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.materialEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Material entry not found' });
      return;
    }

    if (!entry.isSentToAccountsPayable) {
      res.status(400).json({ error: 'Material entry must be sent for approval first' });
      return;
    }

    if (entry.isApprovedByAccountsPayable) {
      res.status(400).json({ error: 'Material entry is already approved' });
      return;
    }

    const access = await canAccessMaterialEntry(authReq, entry.createdByUserId, entry.employeeId);
    if (!access.isSupervisor && !access.isAccountsPayable) {
      res.status(403).json({ error: 'You do not have permission to approve this material entry' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextEntry = await tx.materialEntry.update({
        where: { id },
        data: { isApprovedByAccountsPayable: true },
        include: {
          project: { select: { name: true, jobNumber: true } },
          employee: { select: { name: true, lastName: true } },
        },
      });

      const impact = getMaterialAmountImpact(nextEntry);
      await applyCommittedCostInvoicedDelta(tx, impact.committedCostEntryId, impact.amount);

      return nextEntry;
    });

    // Auto-dismiss linked alerts for all recipients
    await archiveLinkedAlerts(id);

    res.json({ data: mapMaterialEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to approve material entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
