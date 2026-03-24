import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { archiveLinkedAlerts } from '../lib/alerts.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getEmployeePermissions, isWorkspaceOwner } from '../middleware/permissions.js';
import {
  createSubcontractorEntrySchema,
  updateSubcontractorEntrySchema,
  PERMISSIONS,
  type SubcontractorEntryResponse,
  getFullName,
} from '@spectra/shared';

const router = Router();

/**
 * Maps a database subcontractor entry to the API response format.
 */
function mapSubcontractorEntry(entry: {
  id: string;
  projectId: number;
  project: { name: string; jobNumber: string };
  employeeId: number | null;
  employee: { name: string; lastName?: string | null } | null;
  subcontractorName: string;
  date: Date | null;
  amount: number;
  poNumber: string | null;
  description: string | null;
  receiptUrl: string | null;
  committedCostEntryId: string | null;
  isDraft: boolean;
  isSentToAccountsPayable: boolean;
  isApprovedByAccountsPayable: boolean;
  createdAt: Date;
}): SubcontractorEntryResponse {
  return {
    id: entry.id,
    projectId: entry.projectId,
    projectName: entry.project.name,
    projectJobNumber: entry.project.jobNumber,
    employeeId: entry.employeeId ?? null,
    employeeName: entry.employee ? getFullName(entry.employee) : null,
    employeeFirstName: entry.employee?.name ?? null,
    employeeLastName: entry.employee?.lastName ?? null,
    subcontractorName: entry.subcontractorName,
    date: entry.date?.toISOString() ?? null,
    amount: entry.amount,
    poNumber: entry.poNumber,
    description: entry.description,
    receiptUrl: entry.receiptUrl,
    committedCostEntryId: entry.committedCostEntryId,
    isDraft: entry.isDraft,
    isSentToAccountsPayable: entry.isSentToAccountsPayable,
    isApprovedByAccountsPayable: entry.isApprovedByAccountsPayable,
    createdAt: entry.createdAt.toISOString(),
  };
}

/**
 * Checks if the user can access/modify a subcontractor entry.
 */
async function canAccessSubcontractorEntry(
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
 * GET /api/subcontractor-entries
 * Returns subcontractor entries: own, subordinate, or all if accounts_payable permission.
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
      // Can see all entries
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

    const entries = await prisma.subcontractorEntry.findMany({
      where: whereClause,
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ data: entries.map(mapSubcontractorEntry) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch subcontractor entries');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/subcontractor-entries/:id
 * Returns a single subcontractor entry by ID.
 * Accessible by the creator, their supervisor, or accounts_payable users.
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.subcontractorEntry.findUnique({
      where: { id },
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
      },
    });

    if (!entry) {
      res.status(404).json({ error: 'Subcontractor entry not found' });
      return;
    }

    const access = await canAccessSubcontractorEntry(
      authReq,
      entry.createdByUserId,
      entry.employeeId,
    );
    if (!access.isCreator && !access.isSupervisor && !access.isAccountsPayable) {
      res
        .status(403)
        .json({ error: 'You do not have permission to view this subcontractor entry' });
      return;
    }

    res.json({ data: mapSubcontractorEntry(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch subcontractor entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/subcontractor-entries
 * Creates a new subcontractor entry.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const parsed = createSubcontractorEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const isDraft = parsed.data.isDraft ?? false;

    const entry = await prisma.subcontractorEntry.create({
      data: {
        projectId: parsed.data.projectId,
        employeeId: parsed.data.employeeId ?? null,
        subcontractorName: parsed.data.subcontractorName,
        date: parsed.data.date ? new Date(parsed.data.date + 'T12:00:00Z') : null,
        amount: parsed.data.amount,
        poNumber: parsed.data.poNumber ?? null,
        description: parsed.data.description ?? null,
        receiptUrl: parsed.data.receiptUrl ?? null,
        committedCostEntryId: parsed.data.committedCostEntryId ?? null,
        isDraft,
        isSentToAccountsPayable: !isDraft,
        createdByUserId: authReq.user.id,
      },
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
      },
    });

    res.status(201).json({ data: mapSubcontractorEntry(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to create subcontractor entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/subcontractor-entries/:id
 * Edits a subcontractor entry. Creator, supervisor, or accounts_payable.
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.subcontractorEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Subcontractor entry not found' });
      return;
    }

    const access = await canAccessSubcontractorEntry(
      authReq,
      entry.createdByUserId,
      entry.employeeId,
    );
    if (!access.isCreator && !access.isSupervisor && !access.isAccountsPayable) {
      res
        .status(403)
        .json({ error: 'You do not have permission to edit this subcontractor entry' });
      return;
    }

    const parsed = updateSubcontractorEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { date, ...restData } = parsed.data;
    const updateData: Record<string, unknown> = { ...restData };
    if (date !== undefined) {
      updateData.date = date ? new Date(date + 'T12:00:00Z') : null;
    }

    // When finalizing a draft, automatically send to accounts payable
    if (parsed.data.isDraft === false && entry.isDraft) {
      updateData.isSentToAccountsPayable = true;
    }

    const updated = await prisma.subcontractorEntry.update({
      where: { id },
      data: updateData,
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
      },
    });

    res.json({ data: mapSubcontractorEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to update subcontractor entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/subcontractor-entries/:id
 * Deletes a subcontractor entry. Creator, supervisor, or accounts_payable.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.subcontractorEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Subcontractor entry not found' });
      return;
    }

    const access = await canAccessSubcontractorEntry(
      authReq,
      entry.createdByUserId,
      entry.employeeId,
    );
    if (!access.isCreator && !access.isSupervisor && !access.isAccountsPayable) {
      res
        .status(403)
        .json({ error: 'You do not have permission to delete this subcontractor entry' });
      return;
    }

    await prisma.subcontractorEntry.delete({ where: { id } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete subcontractor entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/subcontractor-entries/:id/ready-for-approval
 * Marks a subcontractor entry as sent to accounts payable. Only the creator can do this.
 */
router.post('/:id/ready-for-approval', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.subcontractorEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Subcontractor entry not found' });
      return;
    }

    if (entry.createdByUserId !== authReq.user.id) {
      res
        .status(403)
        .json({ error: 'Only the creator can submit this subcontractor entry for approval' });
      return;
    }

    if (entry.isSentToAccountsPayable) {
      res.status(400).json({ error: 'Subcontractor entry is already sent for approval' });
      return;
    }

    const updated = await prisma.subcontractorEntry.update({
      where: { id },
      data: { isSentToAccountsPayable: true },
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
      },
    });

    res.json({ data: mapSubcontractorEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to mark subcontractor entry as ready for approval');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/subcontractor-entries/:id/approve
 * Approves a subcontractor entry. Supervisor or accounts_payable.
 */
router.post('/:id/approve', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.subcontractorEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Subcontractor entry not found' });
      return;
    }

    if (!entry.isSentToAccountsPayable) {
      res.status(400).json({ error: 'Subcontractor entry must be sent for approval first' });
      return;
    }

    if (entry.isApprovedByAccountsPayable) {
      res.status(400).json({ error: 'Subcontractor entry is already approved' });
      return;
    }

    const access = await canAccessSubcontractorEntry(
      authReq,
      entry.createdByUserId,
      entry.employeeId,
    );
    if (!access.isSupervisor && !access.isAccountsPayable) {
      res
        .status(403)
        .json({ error: 'You do not have permission to approve this subcontractor entry' });
      return;
    }

    const updated = await prisma.subcontractorEntry.update({
      where: { id },
      data: { isApprovedByAccountsPayable: true },
      include: {
        project: { select: { name: true, jobNumber: true } },
        employee: { select: { name: true, lastName: true } },
      },
    });

    // Auto-dismiss linked alerts for all recipients
    await archiveLinkedAlerts(id);

    res.json({ data: mapSubcontractorEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to approve subcontractor entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
