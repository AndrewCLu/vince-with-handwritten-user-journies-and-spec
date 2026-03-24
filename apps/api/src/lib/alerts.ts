import { prisma } from './prisma.js';
import { logger } from './logging.js';

interface CreateAlertParams {
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  linkUrl?: string;
  linkedApprovalId?: string;
  /** The user who performed the action that triggered this alert. Null for system/cron alerts. */
  createdByUserId?: string | null;
  recipientUserIds: string[];
}

/**
 * Creates an alert with recipients, applying self-alert suppression and user preference filtering.
 *
 * - Removes `createdByUserId` from recipients (users don't get alerts for their own actions)
 * - Checks each recipient's AlertPreference for this alert type; excludes opted-out users
 * - Creates the Alert record and AlertRecipient records for remaining recipients
 *
 * Returns the created alert, or null if no recipients remain after filtering.
 */
export async function createAlert(params: CreateAlertParams): Promise<{ id: string } | null> {
  const {
    type,
    title,
    message,
    data,
    linkUrl,
    linkedApprovalId,
    createdByUserId,
    recipientUserIds,
  } = params;

  // Self-alert suppression: remove the creator from recipients
  let filteredIds = createdByUserId
    ? recipientUserIds.filter((id) => id !== createdByUserId)
    : [...recipientUserIds];

  if (filteredIds.length === 0) return null;

  // Check user preferences: exclude users who have disabled this alert type
  try {
    const disabledPrefs = await prisma.alertPreference.findMany({
      where: {
        userId: { in: filteredIds },
        alertType: type as any,
        enabled: false,
      },
      select: { userId: true },
    });

    if (disabledPrefs.length > 0) {
      const disabledUserIds = new Set(disabledPrefs.map((p) => p.userId));
      filteredIds = filteredIds.filter((id) => !disabledUserIds.has(id));
    }
  } catch (error) {
    // If preference check fails, proceed without filtering
    logger.warn({ error, type }, 'Failed to check alert preferences, proceeding without filtering');
  }

  if (filteredIds.length === 0) return null;

  // Deduplicate
  const uniqueIds = [...new Set(filteredIds)];

  const alert = await prisma.alert.create({
    data: {
      type: type as any,
      title,
      message,
      data: (data as any) ?? undefined,
      linkUrl: linkUrl ?? null,
      linkedApprovalId: linkedApprovalId ?? null,
      createdByUserId: createdByUserId ?? null,
      recipients: {
        create: uniqueIds.map((userId) => ({ userId })),
      },
    },
  });

  return { id: alert.id };
}

/**
 * Archives all alerts linked to a specific approval for all recipients.
 * Used when an approval is resolved (approved, denied, etc.).
 */
export async function archiveLinkedAlerts(linkedApprovalId: string): Promise<void> {
  await prisma.alertRecipient.updateMany({
    where: {
      alert: { linkedApprovalId },
      archivedAt: null,
    },
    data: { archivedAt: new Date() },
  });
}

/**
 * Archives all alerts linked to any of the given approval IDs for all recipients.
 * Used for bulk approval operations.
 */
export async function archiveLinkedAlertsBulk(linkedApprovalIds: string[]): Promise<void> {
  if (linkedApprovalIds.length === 0) return;
  await prisma.alertRecipient.updateMany({
    where: {
      alert: { linkedApprovalId: { in: linkedApprovalIds } },
      archivedAt: null,
    },
    data: { archivedAt: new Date() },
  });
}
