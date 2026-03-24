import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  createDailyLogSchema,
  PERMISSIONS,
  updateDailyLogSchema,
  type DailyLogResponse,
  getFullName,
} from '@spectra/shared';

const router = Router();

/**
 * Maps a database daily log entry to the API response format.
 */
function mapDailyLog(entry: {
  id: string;
  projectId: number;
  project: { name: string; jobNumber: string };
  employeeId: number;
  employee: { name: string; lastName?: string | null };
  date: Date;
  weekday: string;
  weather: string | null;
  temperature: string | null;
  projectDelays: string | null;
  subcontractors: Array<{
    id: string;
    name: string;
    crewSize: number | null;
    hours: number | null;
  }>;
  notes: string | null;
  pictureUrls: string[];
  crewDescription: string | null;
  crewSize: number | null;
  createdAt: Date;
}): DailyLogResponse {
  return {
    id: entry.id,
    projectId: entry.projectId,
    projectName: entry.project.name,
    projectJobNumber: entry.project.jobNumber,
    employeeId: entry.employeeId,
    employeeName: getFullName(entry.employee),
    employeeFirstName: entry.employee.name,
    employeeLastName: entry.employee.lastName ?? '',
    date: entry.date.toISOString(),
    weekday: entry.weekday,
    weather: entry.weather,
    temperature: entry.temperature,
    projectDelays: entry.projectDelays,
    subcontractors: entry.subcontractors.map((s) => ({
      id: s.id,
      name: s.name,
      crewSize: s.crewSize,
      hours: s.hours,
    })),
    notes: entry.notes,
    pictureUrls: entry.pictureUrls,
    crewDescription: entry.crewDescription,
    crewSize: entry.crewSize,
    createdAt: entry.createdAt.toISOString(),
  };
}

const includeFields = {
  project: { select: { name: true, jobNumber: true } },
  employee: { select: { name: true, lastName: true } },
  subcontractors: { select: { id: true, name: true, crewSize: true, hours: true } },
};

/**
 * GET /api/daily-logs
 * Returns daily logs created by the current user.
 * Optional query param: projectId (filters by project)
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const projectId = req.query.projectId ? parseInt(req.query.projectId as string) : undefined;

    const where: { createdByUserId?: string; projectId?: number } = {};
    if (projectId && !isNaN(projectId)) {
      // When filtering by project, show all entries for that project
      where.projectId = projectId;
    } else {
      // Without project filter, show only the current user's entries
      where.createdByUserId = authReq.user.id;
    }

    const entries = await prisma.dailyLogEntry.findMany({
      where,
      include: includeFields,
      orderBy: { date: 'desc' },
    });

    res.json({ data: entries.map(mapDailyLog) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch daily logs');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/daily-logs/:id
 * Returns a single daily log by ID.
 * Accessible by the creator or their supervisor/admin.
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.dailyLogEntry.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!entry) {
      res.status(404).json({ error: 'Daily log not found' });
      return;
    }

    if (entry.createdByUserId !== authReq.user.id) {
      // Check if requester is supervisor or admin
      let canAccess = false;
      if (authReq.user.employeeId) {
        const entryEmployee = await prisma.employee.findUnique({
          where: { id: entry.employeeId },
          select: { supervisorId: true },
        });
        if (entryEmployee?.supervisorId === authReq.user.employeeId) {
          canAccess = true;
        }
        if (!canAccess) {
          const { isWorkspaceOwner, getEmployeePermissions } =
            await import('../middleware/permissions.js');
          const ownerBypass = await isWorkspaceOwner(authReq.user.employeeId);
          if (ownerBypass) {
            canAccess = true;
          } else {
            const perms = await getEmployeePermissions(authReq.user.employeeId);
            if (perms.has(PERMISSIONS.DAILY_LOGS_VIEW)) canAccess = true;
          }
        }
      }
      if (!canAccess) {
        res.status(403).json({ error: 'You do not have permission to view this daily log' });
        return;
      }
    }

    res.json({ data: mapDailyLog(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch daily log');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/daily-logs
 * Creates a new daily log.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;

    if (!authReq.user.employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    const parsed = createDailyLogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { subcontractors, ...logData } = parsed.data;

    const entry = await prisma.dailyLogEntry.create({
      data: {
        projectId: logData.projectId,
        employeeId: authReq.user.employeeId,
        date: new Date(logData.date),
        weekday: logData.weekday,
        weather: logData.weather ?? null,
        temperature: logData.temperature ?? null,
        projectDelays: logData.projectDelays ?? null,
        notes: logData.notes ?? null,
        pictureUrls: logData.pictureUrls ?? [],
        crewDescription: logData.crewDescription ?? null,
        crewSize: logData.crewSize ?? null,
        createdByUserId: authReq.user.id,
        subcontractors: subcontractors?.length ? { create: subcontractors } : undefined,
      },
      include: includeFields,
    });

    res.status(201).json({ data: mapDailyLog(entry) });
  } catch (error) {
    logger.error({ error }, 'Failed to create daily log');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/daily-logs/:id
 * Edits own daily log.
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.dailyLogEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Daily log not found' });
      return;
    }

    if (entry.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'You can only edit your own daily logs' });
      return;
    }

    const parsed = updateDailyLogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { subcontractors, date, ...rest } = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      if (subcontractors !== undefined) {
        await tx.subcontractorLogEntry.deleteMany({ where: { dailyLogEntryId: id } });
        if (subcontractors.length > 0) {
          await tx.subcontractorLogEntry.createMany({
            data: subcontractors.map((s) => ({ ...s, dailyLogEntryId: id })),
          });
        }
      }

      const updateData: Record<string, unknown> = { ...rest };
      if (date !== undefined) updateData.date = new Date(date);

      return tx.dailyLogEntry.update({
        where: { id },
        data: updateData,
        include: includeFields,
      });
    });

    res.json({ data: mapDailyLog(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to update daily log');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/daily-logs/:id
 * Deletes own daily log.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const entry = await prisma.dailyLogEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ error: 'Daily log not found' });
      return;
    }

    if (entry.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'You can only delete your own daily logs' });
      return;
    }

    await prisma.dailyLogEntry.delete({ where: { id } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete daily log');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
