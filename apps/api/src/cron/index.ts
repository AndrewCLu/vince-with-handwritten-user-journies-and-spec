import cron from 'node-cron';
import type { ScheduledTask } from 'node-cron';
import { prisma } from '../lib/prisma.js';
import { createAlert } from '../lib/alerts.js';
import { sendEmail } from '../lib/email.js';
import { logger } from '../lib/logging.js';
import { BILLING_ALERT_TYPES } from '@spectra/shared';

const scheduledTasks: ScheduledTask[] = [];

/**
 * Initializes all cron jobs. Call once on server startup.
 */
export function initCronJobs(): void {
  // Daily at midnight: check reminders due today and create alerts
  scheduledTasks.push(
    cron.schedule('0 0 * * *', async () => {
      await checkReminders();
      await checkBillingDueDates();
    }),
  );

  // M-F every hour Eastern: send unread alert digest emails to users whose preferred time matches
  scheduledTasks.push(
    cron.schedule(
      '0 * * * 1-5',
      async () => {
        await sendUnreadAlertDigests();
      },
      { timezone: 'America/New_York' },
    ),
  );

  logger.info('Cron jobs initialized');
}

/**
 * Stops all scheduled cron jobs. Call on server shutdown.
 */
export function stopCronJobs(): void {
  for (const task of scheduledTasks) {
    task.stop();
  }
  scheduledTasks.length = 0;
}

/**
 * Checks for reminders due today (not completed) and creates REMINDER_DUE alerts
 * for the user who created the reminder.
 */
async function checkReminders(): Promise<void> {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const dueReminders = await prisma.reminder.findMany({
      where: {
        isCompleted: false,
        reminderDate: { gte: today, lt: tomorrow },
      },
      include: { project: { select: { name: true, jobNumber: true } } },
    });

    for (const reminder of dueReminders) {
      const user = await prisma.user.findFirst({
        where: { id: reminder.createdById },
      });
      if (!user) {
        logger.warn({ createdById: reminder.createdById }, 'Reminder creator user not found');
        continue;
      }

      await createAlert({
        type: 'REMINDER_DUE',
        title: `Reminder: ${reminder.title}`,
        message:
          reminder.message ??
          `Reminder due for project ${reminder.project.jobNumber} - ${reminder.project.name}`,
        data: { reminderId: reminder.id, projectId: reminder.projectId },
        linkUrl: `/projects/${reminder.projectId}`,
        linkedApprovalId: reminder.id,
        createdByUserId: null,
        recipientUserIds: [user.id],
      });
    }

    if (dueReminders.length > 0) {
      logger.info({ count: dueReminders.length }, 'Created reminder alerts');
    }
  } catch (error) {
    logger.error({ error }, 'Failed to check reminders');
  }
}

/**
 * Checks for projects with recurring billing due dates that match today's day-of-month.
 * Creates PENCIL_COPY_DUE and FINAL_INVOICE_DUE alerts for project managers.
 * Uses "Monthly Invoice" terminology for recurring billing projects.
 */
async function checkBillingDueDates(): Promise<void> {
  try {
    const today = new Date();
    const dayOfMonth = today.getDate();

    // Find active projects with recurring billing where pencil copy is due today
    const pencilCopyProjects = await prisma.project.findMany({
      where: {
        isRecurringBilling: true,
        pencilCopyMonthlyDate: dayOfMonth,
        jobStatus: 'ACTIVE',
      },
      include: {
        projectManager: { select: { userId: true } },
      },
    });

    for (const project of pencilCopyProjects) {
      const userId = project.projectManager?.userId;
      if (!userId) continue;

      await createAlert({
        type: 'PENCIL_COPY_DUE',
        title: `Pencil copy due: ${project.jobNumber}`,
        message: `Pencil copy billing is due today for project ${project.jobNumber} - ${project.name}`,
        data: { projectId: project.id },
        linkUrl: `/projects/${project.id}`,
        createdByUserId: null,
        recipientUserIds: [userId],
      });
    }

    // Find active projects with recurring billing where monthly invoice is due today
    const invoiceProjects = await prisma.project.findMany({
      where: {
        isRecurringBilling: true,
        invoiceMonthlyDate: dayOfMonth,
        jobStatus: 'ACTIVE',
      },
      include: {
        projectManager: { select: { userId: true } },
      },
    });

    for (const project of invoiceProjects) {
      const userId = project.projectManager?.userId;
      if (!userId) continue;

      const label = project.isRecurringBilling ? 'Monthly invoice' : 'Final invoice';
      await createAlert({
        type: 'FINAL_INVOICE_DUE',
        title: `${label} due: ${project.jobNumber}`,
        message: `${label} is due today for project ${project.jobNumber} - ${project.name}`,
        data: { projectId: project.id },
        linkUrl: `/projects/${project.id}`,
        createdByUserId: null,
        recipientUserIds: [userId],
      });
    }

    const total = pencilCopyProjects.length + invoiceProjects.length;
    if (total > 0) {
      logger.info(
        { pencilCopy: pencilCopyProjects.length, invoice: invoiceProjects.length },
        'Created billing due date alerts',
      );
    }
  } catch (error) {
    logger.error({ error }, 'Failed to check billing due dates');
  }
}

/**
 * Sends digest emails to users who have unread, non-archived, non-trashed alerts
 * matching BILLING_ALERT_TYPES (same filter as the UI).
 * Runs every hour M-F and only sends to users whose emailDigestFrequency is 'daily'
 * and whose emailDigestTime matches the current hour in Eastern time.
 */
async function sendUnreadAlertDigests(): Promise<void> {
  try {
    // Get current hour in Eastern time as a 2-digit string
    const currentHour = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'America/New_York',
    }).format(new Date());
    const currentTimeString = `${currentHour}:00`;

    const activeRecipients = await prisma.alertRecipient.findMany({
      where: {
        readAt: null,
        archivedAt: null,
        trashedAt: null,
        alert: { type: { in: BILLING_ALERT_TYPES } },
        user: {
          emailDigestFrequency: 'daily',
          emailDigestTime: currentTimeString,
        },
      },
      include: {
        alert: true,
        user: { select: { id: true, email: true, name: true } },
      },
    });

    if (activeRecipients.length === 0) return;

    // Group by user
    const byUser = new Map<
      string,
      {
        email: string;
        name: string;
        alerts: Array<{ title: string; message: string }>;
      }
    >();
    for (const recipient of activeRecipients) {
      const existing = byUser.get(recipient.userId);
      if (existing) {
        existing.alerts.push({
          title: recipient.alert.title,
          message: recipient.alert.message,
        });
      } else {
        byUser.set(recipient.userId, {
          email: recipient.user.email,
          name: recipient.user.name,
          alerts: [{ title: recipient.alert.title, message: recipient.alert.message }],
        });
      }
    }

    for (const [, userData] of byUser) {
      const alertLines = userData.alerts
        .slice(0, 20)
        .map((a) => `<li><strong>${a.title}</strong>: ${a.message}</li>`)
        .join('\n');

      const moreText =
        userData.alerts.length > 20
          ? `<p>...and ${userData.alerts.length - 20} more unread alerts.</p>`
          : '';

      const html = `
        <h2>Unread Alerts Digest</h2>
        <p>Hi ${userData.name},</p>
        <p>You have ${userData.alerts.length} unread alert${userData.alerts.length === 1 ? '' : 's'}:</p>
        <ul>${alertLines}</ul>
        ${moreText}
        <p>Log in to Spectra to review and resolve your alerts.</p>
      `;

      try {
        await sendEmail({
          to: userData.email,
          subject: `Spectra: You have ${userData.alerts.length} unread alert${userData.alerts.length === 1 ? '' : 's'}`,
          html,
        });
      } catch {
        // sendEmail already logs the error, continue with other users
      }
    }

    logger.info(
      { userCount: byUser.size, alertCount: activeRecipients.length },
      'Sent unread alert digest emails',
    );
  } catch (error) {
    logger.error({ error }, 'Failed to send unread alert digests');
  }
}
