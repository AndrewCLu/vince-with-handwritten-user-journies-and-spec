import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getEmployeePermissions, isWorkspaceOwner } from '../middleware/permissions.js';
import { PERMISSIONS, type ApprovalCountResponse } from '@spectra/shared';

const router = Router();

/**
 * GET /api/approvals/pending-count
 * Returns the count of items pending the current user's approval.
 * Counts time sheets, expense entries, and time-off requests.
 *
 * Uses the same filtering logic as the individual pending-approval endpoints
 * so the badge count matches the sum of items displayed on the approvals page.
 */
router.get('/pending-count', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user?.employeeId;

    if (!employeeId) {
      const data: ApprovalCountResponse = { pendingCount: 0 };
      res.json({ data });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    const isPayroll = perms.has(PERMISSIONS.PAYROLL_VIEW) || ownerBypass;
    const isAdmin = ownerBypass;

    const subordinates = await prisma.employee.findMany({
      where: { supervisorId: employeeId },
      select: { id: true },
    });
    const subordinateIds = subordinates.map((s) => s.id);
    const isSupervisor = subordinateIds.length > 0;

    // Count time sheets using the same OR conditions as /api/time-sheets/pending-approval
    // Use findMany instead of count to get the deduplicated set of sheet IDs
    const sheetOrConditions: Record<string, unknown>[] = [];

    if (isSupervisor) {
      sheetOrConditions.push({
        status: 'SUBMITTED',
        entries: { some: { employeeId: { in: subordinateIds } } },
      });
      const subordinateUserIds = await prisma.user.findMany({
        where: { employeeId: { in: subordinateIds } },
        select: { id: true },
      });
      if (subordinateUserIds.length > 0) {
        sheetOrConditions.push({
          status: 'SUBMITTED',
          createdByUserId: { in: subordinateUserIds.map((u) => u.id) },
        });
      }
    }

    if (isPayroll) {
      sheetOrConditions.push({ status: 'APPROVED_BY_SUPERVISOR' });
      sheetOrConditions.push({ status: 'SUBMITTED' });
    }

    let sheetCount = 0;
    if (sheetOrConditions.length > 0) {
      sheetCount = await prisma.timeSheet.count({
        where: { OR: sheetOrConditions },
      });
    }

    // Count material entries pending AP approval (exclude drafts, matching the list endpoint)
    let expenseCount = 0;
    if (isPayroll) {
      expenseCount = await prisma.materialEntry.count({
        where: {
          isDraft: false,
          isSentToAccountsPayable: true,
          isApprovedByAccountsPayable: false,
        },
      });
    }

    // Count pending time-off requests
    let timeOffCount = 0;
    if (isAdmin) {
      timeOffCount = await prisma.timeOffRequest.count({
        where: { status: 'PENDING' },
      });
    } else if (isSupervisor) {
      timeOffCount = await prisma.timeOffRequest.count({
        where: {
          supervisorEmployeeId: employeeId,
          status: 'PENDING',
        },
      });
    }

    const pendingCount = sheetCount + expenseCount + timeOffCount;
    const data: ApprovalCountResponse = { pendingCount };
    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch approval pending count');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
