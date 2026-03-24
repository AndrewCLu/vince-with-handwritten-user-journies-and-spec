import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { createAlert } from '../lib/alerts.js';
import { parseCalendarDateTime } from '../lib/calendar-time.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { isWorkspaceOwner, getEmployeePermissions } from '../middleware/permissions.js';
import {
  createTimeOffRequestSchema,
  PERMISSIONS,
  TIME_OFF_TYPE_LABELS,
  type TimeOffRequestResponse,
  type TimeOffRequestStatus,
  getFullName,
} from '@spectra/shared';

const router = Router();

const requestInclude = {
  employee: { select: { name: true, lastName: true } },
  requestedByEmployee: { select: { name: true, lastName: true } },
  supervisorEmployee: { select: { name: true, lastName: true } },
};

function toTimeOffResponse(request: {
  id: string;
  type: string;
  startDate: Date;
  endDate: Date;
  notes: string | null;
  status: string;
  employeeId: number;
  employee: { name: string; lastName?: string | null };
  requestedByEmployeeId: number;
  requestedByEmployee: { name: string; lastName?: string | null };
  supervisorEmployeeId: number;
  supervisorEmployee: { name: string; lastName?: string | null };
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  calendarEventId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): TimeOffRequestResponse {
  return {
    id: request.id,
    type: request.type as TimeOffRequestResponse['type'],
    startDate: request.startDate.toISOString(),
    endDate: request.endDate.toISOString(),
    notes: request.notes,
    status: request.status as TimeOffRequestStatus,
    employeeId: request.employeeId,
    employeeName: getFullName(request.employee),
    employeeFirstName: request.employee.name,
    employeeLastName: request.employee.lastName ?? '',
    requestedByEmployeeId: request.requestedByEmployeeId,
    requestedByEmployeeName: getFullName(request.requestedByEmployee),
    supervisorEmployeeId: request.supervisorEmployeeId,
    supervisorEmployeeName: getFullName(request.supervisorEmployee),
    reviewedByUserId: request.reviewedByUserId,
    reviewedAt: request.reviewedAt?.toISOString() ?? null,
    calendarEventId: request.calendarEventId,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}

/**
 * POST /api/time-off
 * Create a time-off request.
 * employeeId must be self or a subordinate.
 * supervisorEmployeeId is auto-set to the target employee's supervisor.
 * Permission: authenticated user
 */
router.post('/', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  try {
    const parsed = createTimeOffRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const currentEmployeeId = authReq.user.employeeId;
    if (!currentEmployeeId) {
      res.status(403).json({ error: 'Only linked employees can create time-off requests' });
      return;
    }

    const targetEmployeeId = parsed.data.employeeId;

    // Users can only request time off for themselves
    if (targetEmployeeId !== currentEmployeeId) {
      res.status(403).json({ error: 'You can only create time-off requests for yourself' });
      return;
    }

    const targetEmployee = await prisma.employee.findUnique({
      where: { id: targetEmployeeId },
      select: { supervisorId: true, name: true, lastName: true },
    });
    if (!targetEmployee) {
      res.status(400).json({ error: 'Employee not found' });
      return;
    }

    const parsedStartDate = parseCalendarDateTime(parsed.data.startDate);
    const parsedEndDate = parseCalendarDateTime(parsed.data.endDate);
    if (!parsedStartDate || !parsedEndDate) {
      res.status(400).json({ error: 'Invalid startDate or endDate' });
      return;
    }

    // If no supervisor, auto-approve (set supervisor to self)
    const hasSupervisor = !!targetEmployee.supervisorId;
    const supervisorId = targetEmployee.supervisorId ?? currentEmployeeId;

    const request = await prisma.timeOffRequest.create({
      data: {
        type: parsed.data.type,
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        notes: parsed.data.notes ?? null,
        status: hasSupervisor ? 'PENDING' : 'APPROVED',
        employeeId: targetEmployeeId,
        requestedByEmployeeId: currentEmployeeId,
        supervisorEmployeeId: supervisorId,
        reviewedByUserId: hasSupervisor ? undefined : authReq.user.id,
        reviewedAt: hasSupervisor ? undefined : new Date(),
        createdByUserId: authReq.user.id,
      },
      include: requestInclude,
    });

    // If auto-approved (no supervisor), create calendar event
    if (!hasSupervisor) {
      try {
        const typeLabel = TIME_OFF_TYPE_LABELS[parsed.data.type] ?? parsed.data.type;
        const calendarEvent = await prisma.calendarEvent.create({
          data: {
            title: `${getFullName(targetEmployee)} - ${typeLabel}`,
            startDate: parsedStartDate,
            endDate: parsedEndDate,
            allDay: true,
            category: 'PTO',
            employeeId: targetEmployeeId,
            createdById: authReq.user.id,
          },
        });
        await prisma.timeOffRequest.update({
          where: { id: request.id },
          data: { calendarEventId: calendarEvent.id },
        });
      } catch (calError) {
        logger.error({ error: calError }, 'Failed to create auto-approved PTO calendar event');
      }
    }

    // Create alert for the supervisor (only if pending approval)
    if (hasSupervisor) {
      try {
        const supervisorUser = await prisma.user.findFirst({
          where: { employeeId: supervisorId },
          select: { id: true },
        });
        if (supervisorUser) {
          const typeLabel = TIME_OFF_TYPE_LABELS[parsed.data.type] ?? parsed.data.type;
          await createAlert({
            type: 'TIME_OFF_REQUEST',
            title: 'New time-off request',
            message: `${getFullName(targetEmployee)} requested ${typeLabel} time off.`,
            linkUrl: '/approvals',
            linkedApprovalId: request.id,
            createdByUserId: authReq.user.id,
            recipientUserIds: [supervisorUser.id],
          });
        }
      } catch (alertError) {
        logger.error({ error: alertError }, 'Failed to create time-off request alert');
      }
    }

    res.status(201).json({ data: toTimeOffResponse(request) });
  } catch (error) {
    logger.error({ error }, 'Failed to create time-off request');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/time-off
 * List time-off requests where user is the employee or requester.
 * Optional status filter.
 * Permission: authenticated user
 */
router.get('/', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  try {
    const currentEmployeeId = authReq.user.employeeId;
    if (!currentEmployeeId) {
      res.json({ data: [] });
      return;
    }

    const ownerBypass = await isWorkspaceOwner(currentEmployeeId);
    const userPerms = await getEmployeePermissions(currentEmployeeId);
    const canManageTimeOff = ownerBypass || userPerms.has(PERMISSIONS.PAYROLL_MANAGE_TIME_OFF);

    const where: Record<string, unknown> = {};

    if (!canManageTimeOff) {
      where.OR = [{ employeeId: currentEmployeeId }, { requestedByEmployeeId: currentEmployeeId }];
    }

    const statusFilter = req.query.status as string | undefined;
    if (statusFilter) {
      where.status = statusFilter;
    }

    const requests = await prisma.timeOffRequest.findMany({
      where,
      include: requestInclude,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.json({ data: requests.map(toTimeOffResponse) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch time-off requests');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/time-off/pending-approval
 * Returns pending time-off requests for the current user's approval.
 * Supervisors see requests where they are the supervisor. Admins see all pending.
 * Permission: authenticated user
 */
router.get('/pending-approval', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  try {
    const currentEmployeeId = authReq.user.employeeId;
    if (!currentEmployeeId) {
      res.json({ data: [] });
      return;
    }

    const ownerBypass = await isWorkspaceOwner(currentEmployeeId);
    const userPerms = await getEmployeePermissions(currentEmployeeId);
    const canManageTimeOff = ownerBypass || userPerms.has(PERMISSIONS.PAYROLL_MANAGE_TIME_OFF);

    const where: Record<string, unknown> = {
      status: 'PENDING',
    };

    if (!canManageTimeOff) {
      where.supervisorEmployeeId = currentEmployeeId;
    }

    const requests = await prisma.timeOffRequest.findMany({
      where,
      include: requestInclude,
      orderBy: { createdAt: 'asc' },
    });

    res.json({ data: requests.map(toTimeOffResponse) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch pending time-off approvals');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time-off/:id/approve
 * Approve a pending time-off request. Auto-creates a PTO calendar event.
 * Permission: supervisor for the request, or admin
 */
router.post('/:id/approve', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  try {
    const currentEmployeeId = authReq.user.employeeId;
    if (!currentEmployeeId) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }

    const request = await prisma.timeOffRequest.findUnique({
      where: { id: req.params.id as string },
      include: {
        employee: { select: { name: true, lastName: true, userId: true } },
        requestedByEmployee: { select: { name: true, lastName: true } },
        supervisorEmployee: { select: { name: true, lastName: true } },
      },
    });

    if (!request) {
      res.status(404).json({ error: 'Time-off request not found' });
      return;
    }

    if (request.status !== 'PENDING') {
      res.status(400).json({ error: 'Only pending requests can be approved' });
      return;
    }

    const ownerBypass = await isWorkspaceOwner(currentEmployeeId);
    const userPerms = await getEmployeePermissions(currentEmployeeId);
    const canManageTimeOff = ownerBypass || userPerms.has(PERMISSIONS.PAYROLL_MANAGE_TIME_OFF);
    if (!canManageTimeOff && request.supervisorEmployeeId !== currentEmployeeId) {
      res.status(403).json({ error: 'Not authorized to approve this request' });
      return;
    }

    const typeLabel =
      TIME_OFF_TYPE_LABELS[request.type as keyof typeof TIME_OFF_TYPE_LABELS] ?? request.type;
    const eventTitle = `${getFullName(request.employee)} - ${typeLabel}`;

    // Create calendar event and update request in a transaction
    const updated = await prisma.$transaction(async (tx) => {
      const calendarEvent = await tx.calendarEvent.create({
        data: {
          title: eventTitle,
          startDate: request.startDate,
          endDate: request.endDate,
          allDay: true,
          category: 'PTO',
          employeeId: request.employeeId,
          createdById: authReq.user.id,
        },
      });

      return tx.timeOffRequest.update({
        where: { id: request.id },
        data: {
          status: 'APPROVED',
          reviewedByUserId: authReq.user.id,
          reviewedAt: new Date(),
          calendarEventId: calendarEvent.id,
        },
        include: requestInclude,
      });
    });

    // Send alert to the employee
    if (request.employee.userId) {
      try {
        await createAlert({
          type: 'TIME_OFF_DECISION',
          title: 'Time-off request approved',
          message: `Your ${typeLabel} request has been approved.`,
          linkUrl: '/my-payroll',
          linkedApprovalId: request.id,
          createdByUserId: authReq.user.id,
          recipientUserIds: [request.employee.userId],
        });
      } catch (alertError) {
        logger.error({ error: alertError }, 'Failed to create time-off approval alert');
      }
    }

    res.json({ data: toTimeOffResponse(updated) });
  } catch (error) {
    logger.error({ error, requestId: req.params.id }, 'Failed to approve time-off request');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time-off/:id/deny
 * Deny a pending time-off request.
 * Permission: supervisor for the request, or admin
 */
router.post('/:id/deny', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  try {
    const currentEmployeeId = authReq.user.employeeId;
    if (!currentEmployeeId) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }

    const request = await prisma.timeOffRequest.findUnique({
      where: { id: req.params.id as string },
      include: {
        employee: { select: { name: true, lastName: true, userId: true } },
        requestedByEmployee: { select: { name: true, lastName: true } },
        supervisorEmployee: { select: { name: true, lastName: true } },
      },
    });

    if (!request) {
      res.status(404).json({ error: 'Time-off request not found' });
      return;
    }

    if (request.status !== 'PENDING') {
      res.status(400).json({ error: 'Only pending requests can be denied' });
      return;
    }

    const ownerBypass = await isWorkspaceOwner(currentEmployeeId);
    const userPerms = await getEmployeePermissions(currentEmployeeId);
    const canManageTimeOff = ownerBypass || userPerms.has(PERMISSIONS.PAYROLL_MANAGE_TIME_OFF);
    if (!canManageTimeOff && request.supervisorEmployeeId !== currentEmployeeId) {
      res.status(403).json({ error: 'Not authorized to deny this request' });
      return;
    }

    const updated = await prisma.timeOffRequest.update({
      where: { id: request.id },
      data: {
        status: 'DENIED',
        reviewedByUserId: authReq.user.id,
        reviewedAt: new Date(),
      },
      include: requestInclude,
    });

    // Send alert to the employee
    const typeLabel =
      TIME_OFF_TYPE_LABELS[request.type as keyof typeof TIME_OFF_TYPE_LABELS] ?? request.type;
    if (request.employee.userId) {
      try {
        await createAlert({
          type: 'TIME_OFF_DECISION',
          title: 'Time-off request denied',
          message: `Your ${typeLabel} request has been denied.`,
          linkUrl: '/my-payroll',
          linkedApprovalId: request.id,
          createdByUserId: authReq.user.id,
          recipientUserIds: [request.employee.userId],
        });
      } catch (alertError) {
        logger.error({ error: alertError }, 'Failed to create time-off denial alert');
      }
    }

    res.json({ data: toTimeOffResponse(updated) });
  } catch (error) {
    logger.error({ error, requestId: req.params.id }, 'Failed to deny time-off request');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
