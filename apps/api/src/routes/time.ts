import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getEmployeePermissions, isWorkspaceOwner } from '../middleware/permissions.js';
import {
  createTimeEntrySchema,
  updateTimeEntrySchema,
  previewSubmissionSchema,
  bulkApproveTimeEntriesSchema,
  bulkReopenTimeEntriesSchema,
  PERMISSIONS,
  type TimeEntryResponse,
  type TimeEntryPreviewFlags,
  type BulkTimeEntryActionResponse,
  getFullName,
} from '@spectra/shared';

const router = Router();

const timeEntryInclude = {
  project: { select: { name: true, jobNumber: true } },
  employee: { select: { name: true, lastName: true } },
  timeSheet: { select: { timesheetNumber: true } },
} as const;

/**
 * Maps a database time entry (with includes) to the API response format.
 */
function mapTimeEntry(entry: any): TimeEntryResponse {
  return {
    id: entry.id,
    projectId: entry.projectId,
    projectName: entry.project?.name ?? null,
    projectJobNumber: entry.project?.jobNumber ?? null,
    employeeId: entry.employeeId,
    employeeName: getFullName(entry.employee),
    employeeFirstName: entry.employee.name,
    employeeLastName: entry.employee.lastName ?? '',
    date: entry.date.toISOString(),
    weekday: entry.weekday,
    shift: entry.shift,
    standardTimeHours: entry.standardTimeHours,
    overtimeHours: entry.overtimeHours,
    doubleTimeHours: entry.doubleTimeHours,
    ptoVacationHours: entry.ptoVacationHours,
    ptoHolidayHours: entry.ptoHolidayHours,
    ptoSickHours: entry.ptoSickHours,
    ptoPersonalHours: entry.ptoPersonalHours,
    status: entry.status,
    homeBaseId: entry.homeBaseId,
    payClassificationId: entry.payClassificationId,
    benefitsId: entry.benefitsId,
    additionalHourlyRate: entry.additionalHourlyRate,
    payrollRunId: entry.payrollRunId,
    timeSheetId: entry.timeSheetId ?? null,
    timesheetNumber: entry.timeSheet?.timesheetNumber ?? null,
    createdAt: entry.createdAt.toISOString(),
  };
}

/**
 * Checks if the requesting user can access/modify a time entry based on ownership, supervisor, or payroll permission.
 */
async function canAccessTimeEntry(
  authReq: AuthenticatedRequest,
  createdByUserId: string,
  employeeId: number,
): Promise<{ isCreator: boolean; isSupervisor: boolean; isPayroll: boolean }> {
  const isCreator = authReq.user.id === createdByUserId;

  let isSupervisor = false;
  if (authReq.user.employeeId) {
    const entryEmployee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { supervisorId: true },
    });
    if (entryEmployee?.supervisorId === authReq.user.employeeId) {
      isSupervisor = true;
    }
  }

  let isPayroll = false;
  if (authReq.user.employeeId) {
    const perms = await getEmployeePermissions(authReq.user.employeeId);
    const ownerBypass = await isWorkspaceOwner(authReq.user.employeeId);
    isPayroll = perms.has(PERMISSIONS.PAYROLL_VIEW) || ownerBypass;
  }

  return { isCreator, isSupervisor, isPayroll };
}

/**
 * GET /api/time
 * Returns time entries: own, subordinate, or all if payroll permission.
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
    const isPayroll = perms.has(PERMISSIONS.PAYROLL_VIEW) || ownerBypass;

    // Get subordinate IDs (used for both access control and admin-only field visibility)
    const subordinates = isPayroll
      ? []
      : await prisma.employee.findMany({
          where: { supervisorId: employeeId },
          select: { id: true },
        });
    const subordinateIdList = subordinates.map((s) => s.id);
    const subordinateIdSet = new Set(subordinateIdList);

    let whereClause: Record<string, unknown> = {};

    if (isPayroll) {
      // Payroll can see all entries
    } else {
      whereClause = {
        OR: [{ createdByUserId: authReq.user.id }, { employeeId: { in: subordinateIdList } }],
      };
    }

    if (req.query.projectId) {
      whereClause.projectId = parseInt(req.query.projectId as string);
    }

    const entries = await prisma.timeEntry.findMany({
      where: whereClause,
      include: timeEntryInclude,
      orderBy: { date: 'desc' },
    });

    // Strip admin-only fields (homeBaseId, payClassificationId, benefitsId, payrollRunId)
    // unless the user is supervisor of the entry's employee or has payroll permission
    res.json({
      data: entries.map((entry) => {
        const mapped = mapTimeEntry(entry);
        const canSeeAdminFields = isPayroll || subordinateIdSet.has(entry.employeeId);
        if (!canSeeAdminFields) {
          mapped.homeBaseId = null;
          mapped.payClassificationId = null;
          mapped.benefitsId = null;
          mapped.payrollRunId = null;
        }
        return mapped;
      }),
    });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch time entries');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time
 * Creates a new time entry.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const parsed = createTimeEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    // Verify the employee exists
    const employee = await prisma.employee.findUnique({
      where: { id: parsed.data.employeeId },
    });
    if (!employee) {
      res.status(400).json({ error: 'Employee not found' });
      return;
    }

    // Grace period: closed projects allow time entries through end of the week they were closed
    if (parsed.data.projectId) {
      const project = await prisma.project.findUnique({
        where: { id: parsed.data.projectId },
        select: { dateClosed: true },
      });
      if (project?.dateClosed) {
        const entryDate = new Date(parsed.data.date);
        // End of week (Sunday) of the close date
        const closeDate = new Date(project.dateClosed);
        const dayOfWeek = closeDate.getUTCDay();
        const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
        const graceDeadline = new Date(closeDate);
        graceDeadline.setUTCDate(graceDeadline.getUTCDate() + daysUntilSunday);
        graceDeadline.setUTCHours(23, 59, 59, 999);

        if (entryDate > graceDeadline) {
          res.status(400).json({
            error:
              'Project is closed. Time entries are only allowed through the end of the week the project was closed.',
          });
          return;
        }
      }
    }

    // PTO balance check and auto-correction
    const ptoCorrectionFlags = await autoCorrectionPto(parsed.data, employee);

    const entry = await prisma.timeEntry.create({
      data: {
        projectId: parsed.data.projectId ?? null,
        employeeId: parsed.data.employeeId,
        date: new Date(parsed.data.date),
        weekday: parsed.data.weekday,
        shift: parsed.data.shift,
        standardTimeHours: parsed.data.standardTimeHours,
        overtimeHours: parsed.data.overtimeHours,
        doubleTimeHours: parsed.data.doubleTimeHours,
        ptoVacationHours: ptoCorrectionFlags.corrected.ptoVacationHours,
        ptoHolidayHours: ptoCorrectionFlags.corrected.ptoHolidayHours,
        ptoSickHours: ptoCorrectionFlags.corrected.ptoSickHours,
        ptoPersonalHours: ptoCorrectionFlags.corrected.ptoPersonalHours,
        homeBaseId: parsed.data.homeBaseId ?? employee.defaultHomeBaseId,
        payClassificationId: parsed.data.payClassificationId ?? employee.defaultPayClassificationId,
        benefitsId: parsed.data.benefitsId ?? employee.defaultBenefitsId,
        additionalHourlyRate:
          parsed.data.additionalHourlyRate ?? employee.additionalHourlyRate ?? null,
        createdByUserId: authReq.user.id,
        status: 'PENDING',
      },
      include: timeEntryInclude,
    });

    res.status(201).json({
      data: mapTimeEntry(entry),
      ptoCorrections: ptoCorrectionFlags.corrections,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to create time entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/time/:id
 * Edits a time entry. Must be creator, supervisor, or payroll.
 * Respects locking rules based on current status.
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.timeEntry.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!entry) {
      res.status(404).json({ error: 'Time entry not found' });
      return;
    }

    const access = await canAccessTimeEntry(authReq, entry.createdByUserId, entry.employeeId);

    // Check edit permissions based on locking rules
    const canEdit = checkEditPermission(entry.status, access);
    if (!canEdit) {
      res.status(403).json({
        error: 'You do not have permission to edit this time entry in its current status',
      });
      return;
    }

    const parsed = updateTimeEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    // Grace period check for closed projects on date change
    const projectId = parsed.data.projectId ?? entry.projectId;
    if (projectId) {
      const project = await prisma.project.findUnique({
        where: { id: projectId },
        select: { dateClosed: true },
      });
      if (project?.dateClosed) {
        const entryDate = parsed.data.date ? new Date(parsed.data.date) : entry.date;
        const closeDate = new Date(project.dateClosed);
        const dayOfWeek = closeDate.getUTCDay();
        const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
        const graceDeadline = new Date(closeDate);
        graceDeadline.setUTCDate(graceDeadline.getUTCDate() + daysUntilSunday);
        graceDeadline.setUTCHours(23, 59, 59, 999);

        if (entryDate > graceDeadline) {
          res.status(400).json({
            error:
              'Project is closed. Time entries are only allowed through the end of the week the project was closed.',
          });
          return;
        }
      }
    }

    const { date, ...rest } = parsed.data;
    const updateData: Record<string, unknown> = { ...rest };
    if (date !== undefined) updateData.date = new Date(date);

    const updated = await prisma.timeEntry.update({
      where: { id },
      data: updateData,
      include: timeEntryInclude,
    });

    res.json({ data: mapTimeEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to update time entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/time/:id
 * Deletes a time entry. Must be creator, supervisor, or payroll.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.timeEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Time entry not found' });
      return;
    }

    const access = await canAccessTimeEntry(authReq, entry.createdByUserId, entry.employeeId);

    if (!access.isCreator && !access.isSupervisor && !access.isPayroll) {
      res.status(403).json({ error: 'You do not have permission to delete this time entry' });
      return;
    }

    await prisma.timeEntry.delete({ where: { id } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete time entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time/preview-submission
 * Preview time entries before submission with highlight flags.
 */
router.post('/preview-submission', requireAuth, async (req, res) => {
  try {
    const parsed = previewSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const entries = await prisma.timeEntry.findMany({
      where: { id: { in: parsed.data.timeEntryIds } },
      include: timeEntryInclude,
    });

    // Group entries by employee and week to check straight time over 40
    const employeeWeeklyHours = new Map<string, number>();
    for (const entry of entries) {
      const weekStart = getWeekStart(entry.date);
      const key = `${entry.employeeId}-${weekStart.toISOString()}`;
      employeeWeeklyHours.set(key, (employeeWeeklyHours.get(key) ?? 0) + entry.standardTimeHours);
    }

    const data = entries.map((entry) => {
      const weekStart = getWeekStart(entry.date);
      const weeklyStKey = `${entry.employeeId}-${weekStart.toISOString()}`;
      const totalWeeklyStHours = employeeWeeklyHours.get(weeklyStKey) ?? 0;

      const isSunday = entry.weekday === 'SUNDAY';

      const flags: TimeEntryPreviewFlags = {
        isNonFirstShift: entry.shift !== 'FIRST',
        hasOvertimeOrDoubleTime: entry.overtimeHours > 0 || entry.doubleTimeHours > 0,
        straightTimeOver40: totalWeeklyStHours > 40,
        ptoAutoCorrected: false,
        weekendStandardTime:
          (entry.weekday === 'SATURDAY' && entry.standardTimeHours > 0) ||
          (isSunday && (entry.standardTimeHours > 0 || entry.overtimeHours > 0)),
      };

      return {
        ...mapTimeEntry(entry),
        flags,
      };
    });

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to preview time entry submission');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time/bulk-approve
 * Bulk-approves time entries to APPROVED_BY_PAYROLL. Requires PAYROLL or ADMIN permission.
 * Already-approved entries count as success (idempotent).
 */
router.post('/bulk-approve', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user.employeeId;

    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    if (!perms.has(PERMISSIONS.PAYROLL_VIEW) && !ownerBypass) {
      res.status(403).json({ error: 'Payroll or admin permission required' });
      return;
    }

    const parsed = bulkApproveTimeEntriesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const entries = await prisma.timeEntry.findMany({
      where: { id: { in: parsed.data.timeEntryIds } },
      select: { id: true, status: true, payrollRunId: true, timeSheetId: true, employeeId: true },
    });

    const foundIds = new Set(entries.map((e) => e.id));
    const succeeded: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    // Report missing IDs
    for (const id of parsed.data.timeEntryIds) {
      if (!foundIds.has(id)) {
        failed.push({ id, error: 'Time entry not found' });
      }
    }

    const approvableStatuses = new Set([
      'PENDING',
      'SENT_TO_SUPERVISOR',
      'UNDER_REVIEW_BY_SUPERVISOR',
      'APPROVED_BY_SUPERVISOR',
      'SENT_TO_PAYROLL',
      'UNDER_REVIEW_BY_PAYROLL',
    ]);
    const toApprove: string[] = [];

    for (const entry of entries) {
      if (entry.payrollRunId) {
        failed.push({ id: entry.id, error: 'Entry is already in a payroll run' });
      } else if (entry.status === 'APPROVED_BY_PAYROLL') {
        succeeded.push(entry.id); // idempotent
      } else if (approvableStatuses.has(entry.status)) {
        toApprove.push(entry.id);
      } else {
        failed.push({ id: entry.id, error: `Cannot approve from status ${entry.status}` });
      }
    }

    // Collect affected TimeSheet IDs and approved employee IDs per sheet
    const affectedSheetEmployees = new Map<string, Set<number>>();
    for (const entry of entries) {
      if (entry.timeSheetId && toApprove.includes(entry.id)) {
        if (!affectedSheetEmployees.has(entry.timeSheetId)) {
          affectedSheetEmployees.set(entry.timeSheetId, new Set());
        }
        affectedSheetEmployees.get(entry.timeSheetId)!.add(entry.employeeId);
      }
    }

    await prisma.$transaction(async (tx) => {
      if (toApprove.length > 0) {
        await tx.timeEntry.updateMany({
          where: { id: { in: toApprove } },
          data: { status: 'APPROVED_BY_PAYROLL' },
        });
      }

      // Sync parent TimeSheet statuses and payrollApprovedEmployeeIds
      for (const [sheetId, approvedEmployeeIds] of affectedSheetEmployees) {
        const sheet = await tx.timeSheet.findUnique({
          where: { id: sheetId },
          select: { status: true, payrollApprovedEmployeeIds: true },
        });
        if (!sheet) continue;

        // Add newly approved employees to the payroll-approved list
        const currentApproved = new Set(sheet.payrollApprovedEmployeeIds ?? []);
        for (const eid of approvedEmployeeIds) {
          currentApproved.add(eid);
        }
        const updatedApprovedIds = Array.from(currentApproved);

        // Re-read all entries for this sheet to determine the correct sheet status
        const sheetEntries = await tx.timeEntry.findMany({
          where: { timeSheetId: sheetId },
          select: { status: true },
        });

        const newSheetStatus = deriveTimeSheetStatus(sheetEntries.map((e) => e.status));
        if (
          newSheetStatus !== sheet.status ||
          updatedApprovedIds.length !== (sheet.payrollApprovedEmployeeIds ?? []).length
        ) {
          await tx.timeSheet.update({
            where: { id: sheetId },
            data: {
              status: newSheetStatus as any,
              payrollApprovedEmployeeIds: updatedApprovedIds,
            },
          });
        }
      }
    });

    succeeded.push(...toApprove);

    const result: BulkTimeEntryActionResponse = { succeeded, failed };
    res.json({ data: result });
  } catch (error) {
    logger.error({ error }, 'Failed to bulk approve time entries');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time/bulk-reopen
 * Bulk-reopens time entries, reverting them to an earlier status. Requires PAYROLL or ADMIN permission.
 * Status transitions:
 *   APPROVED_BY_PAYROLL → APPROVED_BY_SUPERVISOR
 *   UNDER_REVIEW_BY_PAYROLL → APPROVED_BY_SUPERVISOR
 *   SENT_TO_PAYROLL → APPROVED_BY_SUPERVISOR
 *   APPROVED_BY_SUPERVISOR → UNDER_REVIEW_BY_SUPERVISOR
 */
router.post('/bulk-reopen', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user.employeeId;

    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    if (!perms.has(PERMISSIONS.PAYROLL_VIEW) && !ownerBypass) {
      res.status(403).json({ error: 'Payroll or admin permission required' });
      return;
    }

    const parsed = bulkReopenTimeEntriesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const entries = await prisma.timeEntry.findMany({
      where: { id: { in: parsed.data.timeEntryIds } },
      select: { id: true, status: true, payrollRunId: true, timeSheetId: true, employeeId: true },
    });

    const foundIds = new Set(entries.map((e) => e.id));
    const succeeded: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    // Report missing IDs
    for (const id of parsed.data.timeEntryIds) {
      if (!foundIds.has(id)) {
        failed.push({ id, error: 'Time entry not found' });
      }
    }

    // Group entries by target status for batch updates
    const revertToApprovedBySupervisor: string[] = [];
    const revertToUnderReviewBySupervisor: string[] = [];

    for (const entry of entries) {
      if (entry.payrollRunId) {
        failed.push({ id: entry.id, error: 'Entry is already in a payroll run' });
        continue;
      }

      switch (entry.status) {
        case 'APPROVED_BY_PAYROLL':
        case 'UNDER_REVIEW_BY_PAYROLL':
        case 'SENT_TO_PAYROLL':
          revertToApprovedBySupervisor.push(entry.id);
          break;
        case 'APPROVED_BY_SUPERVISOR':
          revertToUnderReviewBySupervisor.push(entry.id);
          break;
        default:
          failed.push({ id: entry.id, error: `Cannot reopen from status ${entry.status}` });
      }
    }

    // Collect affected TimeSheet IDs and the employee IDs being kicked back per sheet
    const affectedSheetEmployees = new Map<string, Set<number>>();
    const allRevertedIds = new Set([
      ...revertToApprovedBySupervisor,
      ...revertToUnderReviewBySupervisor,
    ]);
    for (const entry of entries) {
      if (entry.timeSheetId && allRevertedIds.has(entry.id)) {
        if (!affectedSheetEmployees.has(entry.timeSheetId)) {
          affectedSheetEmployees.set(entry.timeSheetId, new Set());
        }
        affectedSheetEmployees.get(entry.timeSheetId)!.add(entry.employeeId);
      }
    }

    await prisma.$transaction(async (tx) => {
      if (revertToApprovedBySupervisor.length > 0) {
        await tx.timeEntry.updateMany({
          where: { id: { in: revertToApprovedBySupervisor } },
          data: { status: 'APPROVED_BY_SUPERVISOR' },
        });
      }
      if (revertToUnderReviewBySupervisor.length > 0) {
        await tx.timeEntry.updateMany({
          where: { id: { in: revertToUnderReviewBySupervisor } },
          data: { status: 'UNDER_REVIEW_BY_SUPERVISOR' },
        });
      }

      // Sync parent TimeSheet statuses with the lowest entry status
      for (const [sheetId, kickedBackEmployeeIds] of affectedSheetEmployees) {
        const sheet = await tx.timeSheet.findUnique({
          where: { id: sheetId },
          select: { status: true, payrollApprovedEmployeeIds: true },
        });
        if (!sheet) continue;

        // Remove kicked-back employees from the payroll-approved list
        const updatedApprovedIds = (sheet.payrollApprovedEmployeeIds ?? []).filter(
          (eid: number) => !kickedBackEmployeeIds.has(eid),
        );

        // Re-read all entries for this sheet to determine the correct sheet status
        const sheetEntries = await tx.timeEntry.findMany({
          where: { timeSheetId: sheetId },
          select: { status: true },
        });

        const newSheetStatus = deriveTimeSheetStatus(sheetEntries.map((e) => e.status));
        if (
          newSheetStatus !== sheet.status ||
          updatedApprovedIds.length !== (sheet.payrollApprovedEmployeeIds ?? []).length
        ) {
          await tx.timeSheet.update({
            where: { id: sheetId },
            data: {
              status: newSheetStatus as any,
              payrollApprovedEmployeeIds: updatedApprovedIds,
            },
          });
        }
      }
    });

    succeeded.push(...revertToApprovedBySupervisor, ...revertToUnderReviewBySupervisor);

    const result: BulkTimeEntryActionResponse = { succeeded, failed };
    res.json({ data: result });
  } catch (error) {
    logger.error({ error }, 'Failed to bulk reopen time entries');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time/:id/ready-for-approval
 * Marks entry as SENT_TO_SUPERVISOR. Only the creator can do this.
 */
router.post('/:id/ready-for-approval', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.timeEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Time entry not found' });
      return;
    }

    if (entry.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'Only the creator can submit this entry for approval' });
      return;
    }

    if (entry.status !== 'PENDING') {
      res
        .status(400)
        .json({ error: 'Time entry must be in PENDING status to submit for approval' });
      return;
    }

    const updated = await prisma.timeEntry.update({
      where: { id },
      data: { status: 'SENT_TO_SUPERVISOR' },
      include: timeEntryInclude,
    });

    res.json({ data: mapTimeEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to mark time entry as ready for approval');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time/:id/approve
 * Approves a time entry. Supervisor approves -> APPROVED_BY_SUPERVISOR.
 * Payroll approves -> APPROVED_BY_PAYROLL.
 */
router.post('/:id/approve', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.timeEntry.findUnique({
      where: { id },
      include: { employee: { select: { supervisorId: true } } },
    });
    if (!entry) {
      res.status(404).json({ error: 'Time entry not found' });
      return;
    }

    const access = await canAccessTimeEntry(authReq, entry.createdByUserId, entry.employeeId);

    let newStatus: string;

    if (access.isPayroll) {
      // Payroll can approve from multiple states
      if (
        entry.status === 'SENT_TO_SUPERVISOR' ||
        entry.status === 'UNDER_REVIEW_BY_SUPERVISOR' ||
        entry.status === 'APPROVED_BY_SUPERVISOR' ||
        entry.status === 'SENT_TO_PAYROLL' ||
        entry.status === 'UNDER_REVIEW_BY_PAYROLL' ||
        entry.status === 'PENDING'
      ) {
        newStatus = 'APPROVED_BY_PAYROLL';
      } else {
        res.status(400).json({ error: 'Time entry cannot be approved from its current status' });
        return;
      }
    } else if (access.isSupervisor) {
      if (entry.status === 'SENT_TO_SUPERVISOR' || entry.status === 'UNDER_REVIEW_BY_SUPERVISOR') {
        newStatus = 'APPROVED_BY_SUPERVISOR';
      } else {
        res
          .status(400)
          .json({ error: 'Time entry must be sent to supervisor or under review to approve' });
        return;
      }
    } else {
      res.status(403).json({ error: 'You do not have permission to approve this time entry' });
      return;
    }

    const updated = await prisma.timeEntry.update({
      where: { id },
      data: { status: newStatus as any },
      include: timeEntryInclude,
    });

    res.json({ data: mapTimeEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to approve time entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time/:id/reopen
 * Reverts a time entry to its previous status based on locking rules.
 */
router.post('/:id/reopen', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.timeEntry.findUnique({
      where: { id },
      include: { employee: { select: { supervisorId: true } } },
    });
    if (!entry) {
      res.status(404).json({ error: 'Time entry not found' });
      return;
    }

    const access = await canAccessTimeEntry(authReq, entry.createdByUserId, entry.employeeId);

    let newStatus: string;

    switch (entry.status) {
      case 'SENT_TO_SUPERVISOR':
        if (!access.isCreator) {
          res.status(403).json({ error: 'Only the creator can reopen this entry' });
          return;
        }
        newStatus = 'PENDING';
        break;

      case 'APPROVED_BY_SUPERVISOR':
        if (!access.isSupervisor && !access.isPayroll) {
          res.status(403).json({ error: 'Only the supervisor can reopen this entry' });
          return;
        }
        newStatus = 'UNDER_REVIEW_BY_SUPERVISOR';
        break;

      case 'SENT_TO_PAYROLL':
        if (!access.isSupervisor && !access.isPayroll) {
          res.status(403).json({ error: 'Only the supervisor can reopen this entry' });
          return;
        }
        newStatus = 'APPROVED_BY_SUPERVISOR';
        break;

      case 'APPROVED_BY_PAYROLL':
        if (!access.isPayroll) {
          res.status(403).json({ error: 'Only payroll can reopen this entry' });
          return;
        }
        newStatus = 'UNDER_REVIEW_BY_PAYROLL';
        break;

      default:
        res.status(400).json({ error: 'Time entry cannot be reopened from its current status' });
        return;
    }

    const updated = await prisma.timeEntry.update({
      where: { id },
      data: { status: newStatus as any },
      include: timeEntryInclude,
    });

    res.json({ data: mapTimeEntry(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to reopen time entry');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * Checks if the user can edit a time entry based on status and access level.
 */
function checkEditPermission(
  status: string,
  access: { isCreator: boolean; isSupervisor: boolean; isPayroll: boolean },
): boolean {
  switch (status) {
    case 'PENDING':
      return access.isCreator;
    case 'SENT_TO_SUPERVISOR':
      return access.isCreator;
    case 'UNDER_REVIEW_BY_SUPERVISOR':
      return access.isSupervisor || access.isPayroll;
    case 'APPROVED_BY_SUPERVISOR':
      return access.isSupervisor || access.isPayroll;
    case 'SENT_TO_PAYROLL':
      return access.isPayroll;
    case 'UNDER_REVIEW_BY_PAYROLL':
      return access.isPayroll;
    case 'APPROVED_BY_PAYROLL':
      return access.isPayroll;
    default:
      return false;
  }
}

/**
 * Calculates PTO auto-corrections based on remaining balance.
 */
async function autoCorrectionPto(
  data: {
    employeeId: number;
    ptoVacationHours: number;
    ptoHolidayHours: number;
    ptoSickHours: number;
    ptoPersonalHours: number;
  },
  employee: {
    ptoVacationHours: number | null;
    ptoHolidayHours: number | null;
    ptoSickHours: number | null;
    ptoPersonalHours: number | null;
  },
) {
  const currentYear = new Date().getFullYear();
  const startOfYear = new Date(currentYear, 0, 1);
  const endOfYear = new Date(currentYear + 1, 0, 1);

  // Count PTO used across all non-rejected statuses (PENDING through APPROVED_BY_PAYROLL)
  const usedPto = await prisma.timeEntry.aggregate({
    where: {
      employeeId: data.employeeId,
      status: {
        in: [
          'PENDING',
          'SENT_TO_SUPERVISOR',
          'UNDER_REVIEW_BY_SUPERVISOR',
          'APPROVED_BY_SUPERVISOR',
          'SENT_TO_PAYROLL',
          'UNDER_REVIEW_BY_PAYROLL',
          'APPROVED_BY_PAYROLL',
        ],
      },
      date: { gte: startOfYear, lt: endOfYear },
    },
    _sum: {
      ptoVacationHours: true,
      ptoHolidayHours: true,
      ptoSickHours: true,
      ptoPersonalHours: true,
    },
  });

  const corrections: Array<{ category: string; original: number; corrected: number }> = [];

  const categories = [
    { key: 'ptoVacationHours' as const, label: 'Vacation', allotted: employee.ptoVacationHours },
    { key: 'ptoHolidayHours' as const, label: 'Holiday', allotted: employee.ptoHolidayHours },
    { key: 'ptoSickHours' as const, label: 'Sick', allotted: employee.ptoSickHours },
    { key: 'ptoPersonalHours' as const, label: 'Personal', allotted: employee.ptoPersonalHours },
  ];

  const corrected = {
    ptoVacationHours: data.ptoVacationHours,
    ptoHolidayHours: data.ptoHolidayHours,
    ptoSickHours: data.ptoSickHours,
    ptoPersonalHours: data.ptoPersonalHours,
  };

  for (const cat of categories) {
    const allotted = cat.allotted ?? 0;
    const used = usedPto._sum[cat.key] ?? 0;
    const remaining = allotted - used;
    const requested = data[cat.key];

    if (requested > remaining) {
      corrected[cat.key] = Math.max(0, remaining);
      corrections.push({
        category: cat.label,
        original: requested,
        corrected: corrected[cat.key],
      });
    }
  }

  return { corrected, corrections };
}

/**
 * Derives the correct TimeSheet status from the statuses of its entries.
 * Maps the "lowest" entry status to the corresponding sheet status:
 *   - Any PENDING → PENDING
 *   - Any SENT_TO_SUPERVISOR / UNDER_REVIEW_BY_SUPERVISOR → SUBMITTED
 *   - All at least APPROVED_BY_SUPERVISOR (but not all APPROVED_BY_PAYROLL) → APPROVED_BY_SUPERVISOR
 *   - All APPROVED_BY_PAYROLL → APPROVED_BY_PAYROLL
 */
function deriveTimeSheetStatus(entryStatuses: string[]): string {
  if (entryStatuses.length === 0) return 'PENDING';

  const statusRank: Record<string, number> = {
    PENDING: 0,
    SENT_TO_SUPERVISOR: 1,
    UNDER_REVIEW_BY_SUPERVISOR: 1,
    APPROVED_BY_SUPERVISOR: 2,
    SENT_TO_PAYROLL: 2,
    UNDER_REVIEW_BY_PAYROLL: 2,
    APPROVED_BY_PAYROLL: 3,
  };

  const minRank = Math.min(...entryStatuses.map((s) => statusRank[s] ?? 0));

  switch (minRank) {
    case 0:
      return 'PENDING';
    case 1:
      return 'SUBMITTED';
    case 2:
      return 'APPROVED_BY_SUPERVISOR';
    case 3:
      return 'APPROVED_BY_PAYROLL';
    default:
      return 'PENDING';
  }
}

/**
 * Gets the Monday of the week for a given date (Mon-Sun week).
 */
function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default router;
