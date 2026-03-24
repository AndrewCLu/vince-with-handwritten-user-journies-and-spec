import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  BILLING_ALERT_TYPES,
  CONFIGURABLE_ALERT_TYPES,
  updateAlertPreferenceSchema,
  type AlertResponse,
  type AlertFolderValue,
  type AlertPreferenceResponse,
} from '@spectra/shared';

const router = Router();

/**
 * Maps a database alert + per-user recipient state to the API response format.
 */
function mapAlert(
  alert: {
    id: string;
    type: string;
    title: string;
    message: string;
    data: unknown;
    linkUrl: string | null;
    linkedApprovalId: string | null;
    createdByUser?: { name: string } | null;
    createdAt: Date;
  },
  recipient: {
    readAt: Date | null;
    archivedAt: Date | null;
    trashedAt: Date | null;
  },
): AlertResponse {
  return {
    id: alert.id,
    type: alert.type as AlertResponse['type'],
    title: alert.title,
    message: alert.message,
    data: (alert.data as Record<string, unknown>) ?? null,
    linkUrl: alert.linkUrl,
    linkedApprovalId: alert.linkedApprovalId,
    createdByName: alert.createdByUser?.name ?? null,
    createdAt: alert.createdAt.toISOString(),
    readAt: recipient.readAt?.toISOString() ?? null,
    archivedAt: recipient.archivedAt?.toISOString() ?? null,
    trashedAt: recipient.trashedAt?.toISOString() ?? null,
  };
}

const VALID_FOLDERS = new Set<AlertFolderValue>(['unread', 'read', 'archived', 'trash']);

/**
 * GET /api/alerts
 * Returns alerts for the current user filtered by folder.
 * - unread: readAt IS NULL, archivedAt IS NULL, trashedAt IS NULL
 * - read: readAt IS NOT NULL, archivedAt IS NULL, trashedAt IS NULL
 * - archived: archivedAt IS NOT NULL, trashedAt IS NULL
 * - trash: trashedAt IS NOT NULL
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const folder = ((req.query.folder as string) || 'unread') as AlertFolderValue;

    if (!VALID_FOLDERS.has(folder)) {
      res.status(400).json({ error: 'Invalid folder. Must be unread, read, archived, or trash.' });
      return;
    }

    let recipientFilter: Record<string, unknown>;
    if (folder === 'trash') {
      recipientFilter = { trashedAt: { not: null } };
    } else if (folder === 'archived') {
      recipientFilter = { archivedAt: { not: null }, trashedAt: null };
    } else if (folder === 'read') {
      recipientFilter = { readAt: { not: null }, archivedAt: null, trashedAt: null };
    } else {
      // unread
      recipientFilter = { readAt: null, archivedAt: null, trashedAt: null };
    }

    const recipients = await prisma.alertRecipient.findMany({
      where: {
        userId: authReq.user.id,
        ...recipientFilter,
        alert: { type: { in: BILLING_ALERT_TYPES } },
      },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
      orderBy: { alert: { createdAt: 'desc' } },
    });

    res.json({ data: recipients.map((r) => mapAlert(r.alert, r)) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch alerts');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/alerts/unread-count
 * Returns the count of unread, non-archived, non-trashed alerts for the current user.
 */
router.get('/unread-count', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;

    const count = await prisma.alertRecipient.count({
      where: {
        userId: authReq.user.id,
        readAt: null,
        archivedAt: null,
        trashedAt: null,
        alert: { type: { in: BILLING_ALERT_TYPES } },
      },
    });

    res.json({ data: { count } });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch unread alert count');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/alerts/folder-counts
 * Returns the count of alerts in each folder for the current user.
 */
router.get('/folder-counts', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const baseWhere = {
      userId: authReq.user.id,
      alert: { type: { in: BILLING_ALERT_TYPES } },
    };

    const [unread, read, archived, trash] = await Promise.all([
      prisma.alertRecipient.count({
        where: { ...baseWhere, readAt: null, archivedAt: null, trashedAt: null },
      }),
      prisma.alertRecipient.count({
        where: { ...baseWhere, readAt: { not: null }, archivedAt: null, trashedAt: null },
      }),
      prisma.alertRecipient.count({
        where: { ...baseWhere, archivedAt: { not: null }, trashedAt: null },
      }),
      prisma.alertRecipient.count({
        where: { ...baseWhere, trashedAt: { not: null } },
      }),
    ]);

    res.json({ data: { unread, read, archived, trash } });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch folder counts');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/read-all
 * Marks all unread, non-archived, non-trashed alerts as read for the current user.
 */
router.post('/read-all', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;

    const result = await prisma.alertRecipient.updateMany({
      where: {
        userId: authReq.user.id,
        readAt: null,
        archivedAt: null,
        trashedAt: null,
        alert: { type: { in: BILLING_ALERT_TYPES } },
      },
      data: { readAt: new Date() },
    });

    res.json({ data: { updatedCount: result.count } });
  } catch (error) {
    logger.error({ error }, 'Failed to mark all alerts as read');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/archive-all
 * Archives all read, non-archived, non-trashed alerts for the current user.
 */
router.post('/archive-all', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;

    const result = await prisma.alertRecipient.updateMany({
      where: {
        userId: authReq.user.id,
        readAt: { not: null },
        archivedAt: null,
        trashedAt: null,
        alert: { type: { in: BILLING_ALERT_TYPES } },
      },
      data: { archivedAt: new Date() },
    });

    res.json({ data: { updatedCount: result.count } });
  } catch (error) {
    logger.error({ error }, 'Failed to archive all alerts');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/trash-all
 * Trashes all archived alerts for the current user.
 */
router.post('/trash-all', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;

    const result = await prisma.alertRecipient.updateMany({
      where: {
        userId: authReq.user.id,
        archivedAt: { not: null },
        trashedAt: null,
        alert: { type: { in: BILLING_ALERT_TYPES } },
      },
      data: { trashedAt: new Date() },
    });

    res.json({ data: { updatedCount: result.count } });
  } catch (error) {
    logger.error({ error }, 'Failed to trash all alerts');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/empty-trash
 * Permanently deletes all trashed AlertRecipient rows for the current user.
 */
router.post('/empty-trash', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;

    const result = await prisma.alertRecipient.deleteMany({
      where: {
        userId: authReq.user.id,
        trashedAt: { not: null },
      },
    });

    res.json({ data: { deletedCount: result.count } });
  } catch (error) {
    logger.error({ error }, 'Failed to empty trash');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/delete-archived
 * Permanently deletes all archived (non-trashed) AlertRecipient rows for the current user.
 */
router.post('/delete-archived', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;

    const result = await prisma.alertRecipient.deleteMany({
      where: {
        userId: authReq.user.id,
        archivedAt: { not: null },
        trashedAt: null,
      },
    });

    res.json({ data: { deletedCount: result.count } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete archived alerts');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/:id/read
 * Marks a single alert as read for the current user.
 */
router.post('/:id/read', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const alertId = req.params.id as string;

    const recipient = await prisma.alertRecipient.findUnique({
      where: { alertId_userId: { alertId, userId: authReq.user.id } },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });
    if (!recipient) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    const updated = await prisma.alertRecipient.update({
      where: { id: recipient.id },
      data: { readAt: new Date() },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });

    res.json({ data: mapAlert(updated.alert, updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to mark alert as read');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/:id/unread
 * Marks a single alert as unread for the current user.
 */
router.post('/:id/unread', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const alertId = req.params.id as string;

    const recipient = await prisma.alertRecipient.findUnique({
      where: { alertId_userId: { alertId, userId: authReq.user.id } },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });
    if (!recipient) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    const updated = await prisma.alertRecipient.update({
      where: { id: recipient.id },
      data: { readAt: null },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });

    res.json({ data: mapAlert(updated.alert, updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to mark alert as unread');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/:id/archive
 * Archives a single alert for the current user (per-user).
 */
router.post('/:id/archive', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const alertId = req.params.id as string;

    const recipient = await prisma.alertRecipient.findUnique({
      where: { alertId_userId: { alertId, userId: authReq.user.id } },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });
    if (!recipient) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    const updated = await prisma.alertRecipient.update({
      where: { id: recipient.id },
      data: { archivedAt: new Date() },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });

    res.json({ data: mapAlert(updated.alert, updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to archive alert');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/:id/unarchive
 * Unarchives a single alert for the current user (moves back to Read).
 */
router.post('/:id/unarchive', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const alertId = req.params.id as string;

    const recipient = await prisma.alertRecipient.findUnique({
      where: { alertId_userId: { alertId, userId: authReq.user.id } },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });
    if (!recipient) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    const updated = await prisma.alertRecipient.update({
      where: { id: recipient.id },
      data: { archivedAt: null, readAt: recipient.readAt ?? new Date() },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });

    res.json({ data: mapAlert(updated.alert, updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to unarchive alert');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/:id/trash
 * Moves an alert to the trash for the current user (per-user).
 */
router.post('/:id/trash', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const alertId = req.params.id as string;

    const recipient = await prisma.alertRecipient.findUnique({
      where: { alertId_userId: { alertId, userId: authReq.user.id } },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });
    if (!recipient) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    const updated = await prisma.alertRecipient.update({
      where: { id: recipient.id },
      data: { trashedAt: new Date() },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });

    res.json({ data: mapAlert(updated.alert, updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to trash alert');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/alerts/:id/restore
 * Restores an alert from the trash (moves back to Read).
 */
router.post('/:id/restore', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const alertId = req.params.id as string;

    const recipient = await prisma.alertRecipient.findUnique({
      where: { alertId_userId: { alertId, userId: authReq.user.id } },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });
    if (!recipient) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    const updated = await prisma.alertRecipient.update({
      where: { id: recipient.id },
      data: { trashedAt: null, archivedAt: null },
      include: { alert: { include: { createdByUser: { select: { name: true } } } } },
    });

    res.json({ data: mapAlert(updated.alert, updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to restore alert');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/alerts/:id
 * Permanently deletes an AlertRecipient row (only from trash).
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const alertId = req.params.id as string;

    const recipient = await prisma.alertRecipient.findUnique({
      where: { alertId_userId: { alertId, userId: authReq.user.id } },
    });
    if (!recipient) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    if (!recipient.trashedAt && !recipient.archivedAt) {
      res.status(400).json({ error: 'Alert must be archived or trashed to delete permanently' });
      return;
    }

    await prisma.alertRecipient.delete({ where: { id: recipient.id } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete alert');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/alerts/preferences
 * Returns the user's alert preferences for all configurable alert types.
 */
router.get('/preferences', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;

    const prefs = await prisma.alertPreference.findMany({
      where: { userId: authReq.user.id },
    });

    const prefMap = new Map(prefs.map((p) => [p.alertType, p.enabled]));

    // Build the full list: all configurable types with their current enabled state
    const result: AlertPreferenceResponse[] = [];
    for (const group of CONFIGURABLE_ALERT_TYPES) {
      for (const t of group.types) {
        result.push({
          alertType: t.type,
          enabled: prefMap.get(t.type as any) ?? true, // default enabled
        });
      }
    }

    res.json({ data: result });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch alert preferences');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/alerts/preferences
 * Upserts a single alert preference for the current user.
 */
router.put('/preferences', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const parsed = updateAlertPreferenceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { alertType, enabled } = parsed.data;

    await prisma.alertPreference.upsert({
      where: {
        userId_alertType: {
          userId: authReq.user.id,
          alertType: alertType as any,
        },
      },
      create: {
        userId: authReq.user.id,
        alertType: alertType as any,
        enabled,
      },
      update: { enabled },
    });

    res.json({ data: { alertType, enabled } });
  } catch (error) {
    logger.error({ error }, 'Failed to update alert preference');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
