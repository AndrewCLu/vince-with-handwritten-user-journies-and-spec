import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { archiveLinkedAlerts } from '../lib/alerts.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requirePermissions } from '../middleware/permissions.js';
import { createReminderSchema, updateReminderSchema, PERMISSIONS } from '@spectra/shared';

const router = Router();

/**
 * GET /api/reminders
 * Returns a list of reminders, optionally filtered by projectId.
 * Permission: projects:view
 */
router.get('/', requireAuth, requirePermissions([PERMISSIONS.PROJECTS_VIEW]), async (req, res) => {
  try {
    const projectId = req.query.projectId ? parseInt(req.query.projectId as string) : undefined;

    const reminders = await prisma.reminder.findMany({
      where: projectId ? { projectId } : undefined,
      orderBy: { reminderDate: 'asc' },
    });

    const data = reminders.map((r) => ({
      ...r,
      reminderDate: r.reminderDate.toISOString(),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch reminders');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/reminders
 * Creates a new reminder for a project.
 * Permission: projects:view
 */
router.post('/', requireAuth, requirePermissions([PERMISSIONS.PROJECTS_VIEW]), async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  try {
    const parsed = createReminderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const project = await prisma.project.findUnique({
      where: { id: parsed.data.projectId },
    });
    if (!project) {
      res.status(400).json({ error: 'Project not found' });
      return;
    }

    const reminder = await prisma.reminder.create({
      data: {
        projectId: parsed.data.projectId,
        title: parsed.data.title,
        message: parsed.data.message ?? null,
        reminderDate: new Date(parsed.data.reminderDate),
        createdById: authReq.user!.id,
      },
    });

    res.status(201).json({
      data: {
        ...reminder,
        reminderDate: reminder.reminderDate.toISOString(),
        createdAt: reminder.createdAt.toISOString(),
        updatedAt: reminder.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    logger.error({ error }, 'Failed to create reminder');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PATCH /api/reminders/:id
 * Updates a reminder. Can only be updated by the creator.
 * Permission: projects:view
 */
router.patch(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_VIEW]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const parsed = updateReminderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const reminder = await prisma.reminder.findUnique({ where: { id: req.params.id as string } });
      if (!reminder) {
        res.status(404).json({ error: 'Reminder not found' });
        return;
      }
      if (reminder.createdById !== authReq.user!.id) {
        res.status(403).json({ error: 'You can only edit your own reminders' });
        return;
      }

      const updateData: Record<string, unknown> = {};
      if (parsed.data.title !== undefined) updateData.title = parsed.data.title;
      if (parsed.data.message !== undefined) updateData.message = parsed.data.message;
      if (parsed.data.reminderDate !== undefined)
        updateData.reminderDate = new Date(parsed.data.reminderDate);

      const updated = await prisma.reminder.update({
        where: { id: req.params.id as string },
        data: updateData,
      });

      res.json({
        data: {
          ...updated,
          reminderDate: updated.reminderDate.toISOString(),
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to update reminder');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/reminders/:id
 * Deletes a reminder. Can only be deleted by the creator.
 * Permission: projects:view
 */
router.delete(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_VIEW]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const reminder = await prisma.reminder.findUnique({ where: { id: req.params.id as string } });
      if (!reminder) {
        res.status(404).json({ error: 'Reminder not found' });
        return;
      }
      if (reminder.createdById !== authReq.user!.id) {
        res.status(403).json({ error: 'You can only delete your own reminders' });
        return;
      }

      await prisma.reminder.delete({ where: { id: req.params.id as string } });

      // Auto-dismiss any REMINDER_DUE alerts linked to this reminder
      await archiveLinkedAlerts(req.params.id as string);

      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete reminder');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/reminders/:id/complete
 * Marks a reminder as completed.
 * Permission: projects:view
 */
router.post(
  '/:id/complete',
  requireAuth,
  requirePermissions([PERMISSIONS.PROJECTS_VIEW]),
  async (req, res) => {
    try {
      const reminder = await prisma.reminder.findUnique({ where: { id: req.params.id as string } });
      if (!reminder) {
        res.status(404).json({ error: 'Reminder not found' });
        return;
      }

      const updated = await prisma.reminder.update({
        where: { id: req.params.id as string },
        data: { isCompleted: true },
      });

      // Auto-dismiss any REMINDER_DUE alerts linked to this reminder
      await archiveLinkedAlerts(req.params.id as string);

      res.json({
        data: {
          ...updated,
          reminderDate: updated.reminderDate.toISOString(),
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to complete reminder');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
