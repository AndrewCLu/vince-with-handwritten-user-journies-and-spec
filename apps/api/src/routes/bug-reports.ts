import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { sendEmail } from '../lib/email.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createBugReportSchema, type BugReportResponse } from '@spectra/shared';
import { getFileBuffer } from '../lib/storage.js';

const router = Router();

const BUG_REPORT_RECIPIENTS = ['andrew@cursive.team', 'rachel@cursive.team', 'vivek@cursive.team'];

/**
 * POST /api/bug-reports
 * Creates a bug report, stores it in the database, and sends an email notification.
 *
 * Request body: CreateBugReportRequest
 * Response: { data: BugReportResponse }
 * Errors: 400 (validation), 500 (server error)
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const parsed = createBugReportSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bug report data', details: parsed.error.flatten() });
      return;
    }

    const data = parsed.data;

    const reporterName = authReq.user.name || 'Unknown User';
    const reporterEmail = authReq.user.email;

    const bugReport = await prisma.bugReport.create({
      data: {
        description: data.description,
        currentPage: data.currentPage,
        environment: data.environment,
        appSource: data.appSource,
        screenshotUrls: data.screenshotUrls,
        navigationHistory: data.navigationHistory,
        apiCallHistory: data.apiCallHistory,
        consoleErrors: data.consoleErrors,
        userAgent: data.userAgent,
        windowWidth: data.windowWidth,
        windowHeight: data.windowHeight,
        reporterUserId: authReq.user.id,
        reporterName,
        reporterEmail,
      },
    });

    // Send email notification (best-effort — DB record is the source of truth)
    try {
      const navHistoryHtml = data.navigationHistory.length
        ? data.navigationHistory
            .map(
              (n) =>
                `<li><code>${n.path}</code> — ${new Date(n.timestamp).toLocaleTimeString()}</li>`,
            )
            .join('')
        : '<li>None captured</li>';

      const apiCallsHtml = data.apiCallHistory.length
        ? data.apiCallHistory
            .map((a) => {
              const isError = a.status !== null && (a.status < 200 || a.status >= 400);
              const style = isError ? ' style="color: red; font-weight: bold;"' : '';
              return `<li${style}><code>${a.method} ${a.url}</code> → ${a.status ?? '?'} (${a.durationMs ?? '?'}ms) — ${new Date(a.timestamp).toLocaleTimeString()}</li>`;
            })
            .join('')
        : '<li>None captured</li>';

      const consoleErrorsHtml = data.consoleErrors.length
        ? data.consoleErrors.map((e) => `<li><code>${e.message}</code></li>`).join('')
        : '<li>None</li>';

      const screenshotLinks = data.screenshotUrls.length
        ? data.screenshotUrls.map((_, i) => `<li>Screenshot ${i + 1} (attached)</li>`).join('')
        : '<li>None attached</li>';

      // Download screenshots from storage to attach to email
      const attachments = await Promise.all(
        data.screenshotUrls.map(async (key, i) => {
          try {
            const content = await getFileBuffer(key);
            const ext = key.substring(key.lastIndexOf('.')).toLowerCase() || '.png';
            return {
              filename: `screenshot-${i + 1}${ext}`,
              content,
              contentType: `image/${ext.slice(1)}`,
            };
          } catch (err) {
            logger.warn({ error: err, key }, 'Failed to download screenshot for email attachment');
            return null;
          }
        }),
      ).then((results) => results.filter((a): a is NonNullable<typeof a> => a !== null));

      const html = `
        <h2>Bug Report from ${reporterName}</h2>
        <p><strong>Reporter:</strong> ${reporterName} (${reporterEmail})</p>
        <p><strong>App:</strong> ${data.appSource.toUpperCase()}</p>
        <p><strong>Environment:</strong> ${data.environment}</p>
        <p><strong>Page:</strong> ${data.currentPage}</p>
        <p><strong>Time:</strong> ${new Date().toISOString()}</p>
        <p><strong>Window:</strong> ${data.windowWidth}x${data.windowHeight}</p>
        <p><strong>User Agent:</strong> ${data.userAgent}</p>

        <h3>Description</h3>
        <p>${data.description.replace(/\n/g, '<br>')}</p>

        <h3>Screenshots</h3>
        <ul>${screenshotLinks}</ul>

        <h3>Navigation History (last ${data.navigationHistory.length} pages)</h3>
        <ul>${navHistoryHtml}</ul>

        <h3>Recent API Calls (last ${data.apiCallHistory.length})</h3>
        <ul>${apiCallsHtml}</ul>

        <h3>Console Errors</h3>
        <ul>${consoleErrorsHtml}</ul>

        <hr>
        <p><small>Bug Report ID: ${bugReport.id}</small></p>
      `;

      await sendEmail({
        to: BUG_REPORT_RECIPIENTS,
        subject: `[Spectra Bug] ${data.description.substring(0, 80)}`,
        html,
        attachments: attachments.length > 0 ? attachments : undefined,
      });
    } catch (emailError) {
      logger.warn(
        { error: emailError, bugReportId: bugReport.id },
        'Failed to send bug report email',
      );
    }

    const response: BugReportResponse = {
      id: bugReport.id,
      description: bugReport.description,
      currentPage: bugReport.currentPage,
      environment: bugReport.environment,
      appSource: bugReport.appSource,
      screenshotUrls: bugReport.screenshotUrls,
      reporterName: bugReport.reporterName,
      reporterEmail: bugReport.reporterEmail,
      createdAt: bugReport.createdAt.toISOString(),
    };

    res.status(201).json({ data: response });
  } catch (error) {
    logger.error({ error }, 'Failed to create bug report');
    res.status(500).json({ error: 'Failed to create bug report' });
  }
});

export default router;
