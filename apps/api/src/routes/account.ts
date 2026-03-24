import { Router } from 'express';
import crypto from 'crypto';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { sendEmail } from '../lib/email.js';
import {
  updateProfileSchema,
  changePasswordSchema,
  changeEmailSchema,
  verifyEmailChangeSchema,
  terminateAllSessionsSchema,
  updateNotificationPreferencesSchema,
  EMAIL_CHANGE_TOKEN_EXPIRY_HOURS,
  type MyAccountProfileResponse,
  type SessionInfo,
  type TimesheetSummaryEntry,
} from '@spectra/shared';

const router = Router();

// ─── Helpers ────────────────────────────────────────────────────────────────

function parseUserAgent(ua: string | null): {
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  browser: string;
  os: string;
} {
  if (!ua) return { deviceType: 'unknown', browser: 'Unknown', os: 'Unknown' };

  let deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown' = 'desktop';
  if (/iPad|tablet/i.test(ua)) deviceType = 'tablet';
  else if (/Mobile|iPhone|Android(?!.*Tablet)/i.test(ua)) deviceType = 'mobile';

  let browser = 'Unknown';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  let os = 'Unknown';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|macOS/i.test(ua)) os = 'macOS';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return { deviceType, browser, os };
}

async function verifyUserPassword(userId: string, password: string): Promise<boolean> {
  const account = await prisma.account.findFirst({
    where: { userId, providerId: 'credential' },
    select: { password: true },
  });
  if (!account?.password) return false;
  return verifyPassword({ hash: account.password, password });
}

// ─── GET /api/account/profile ───────────────────────────────────────────────

/**
 * Returns the authenticated user's full profile including employee info.
 */
router.get('/profile', requireAuth, async (req, res) => {
  const { user } = req as AuthenticatedRequest;

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      include: {
        employee: {
          include: {
            supervisor: { select: { name: true } },
            defaultHomeBase: { select: { title: true } },
            defaultPayClassification: { select: { title: true } },
            defaultBenefits: { select: { title: true } },
            department: { select: { name: true } },
            permissions: { select: { permissionName: true } },
            subordinates: { select: { id: true } },
          },
        },
      },
    });

    if (!dbUser) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const emp = dbUser.employee;

    const data: MyAccountProfileResponse = {
      userId: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      image: dbUser.image,
      phoneNumber: emp?.phoneNumber ?? null,
      lastLoginAt: dbUser.lastLoginAt?.toISOString() ?? null,
      pendingEmail: dbUser.pendingEmail,
      emailDigestFrequency:
        dbUser.emailDigestFrequency as MyAccountProfileResponse['emailDigestFrequency'],
      emailDigestTime: dbUser.emailDigestTime ?? '08:00',

      employeeId: emp?.id ?? null,
      employeeNumber: emp?.employeeNumber ?? null,
      homeBase: emp?.defaultHomeBase?.title ?? null,
      payClassification: emp?.defaultPayClassification?.title ?? null,
      benefits: emp?.defaultBenefits?.title ?? null,
      department: emp?.department?.name ?? null,
      supervisor: emp?.supervisor?.name ?? null,
      permissions: emp?.permissions?.map((p) => p.permissionName) ?? [],
      isActive: emp?.isActive ?? true,
      isWorkspaceOwner: emp?.isWorkspaceOwner ?? false,
      isSupervisor: (emp?.subordinates?.length ?? 0) > 0,

      ptoVacationHours: emp?.ptoVacationHours ?? null,
      ptoHolidayHours: emp?.ptoHolidayHours ?? null,
      ptoSickHours: emp?.ptoSickHours ?? null,
      ptoPersonalHours: emp?.ptoPersonalHours ?? null,
      ptoVacationDays: emp?.ptoVacationDays ?? null,
      ptoHolidayDays: emp?.ptoHolidayDays ?? null,
      ptoSickDays: emp?.ptoSickDays ?? null,
      ptoPersonalDays: emp?.ptoPersonalDays ?? null,
    };

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch account profile');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PUT /api/account/profile ───────────────────────────────────────────────

/**
 * Updates the user's editable profile fields (name, phone, avatar).
 * Syncs name to both user and employee tables.
 */
router.put('/profile', requireAuth, async (req, res) => {
  const { user } = req as AuthenticatedRequest;

  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { name, phoneNumber, image } = parsed.data;

    const updates: Record<string, unknown> = {};
    if (name !== undefined) updates.name = name;
    if (image !== undefined) updates.image = image;

    await prisma.$transaction(async (tx) => {
      if (Object.keys(updates).length > 0) {
        await tx.user.update({ where: { id: user.id }, data: updates });
      }

      if (user.employeeId) {
        const empUpdates: Record<string, unknown> = {};
        if (name !== undefined) empUpdates.name = name;
        if (phoneNumber !== undefined) empUpdates.phoneNumber = phoneNumber;
        if (Object.keys(empUpdates).length > 0) {
          await tx.employee.update({ where: { id: user.employeeId }, data: empUpdates });
        }
      }
    });

    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to update account profile');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/account/change-password ──────────────────────────────────────

/**
 * Changes the user's password. Requires current password.
 * Invalidates all other sessions on success.
 */
router.post('/change-password', requireAuth, async (req, res) => {
  const { user, session } = req as AuthenticatedRequest;

  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { currentPassword, newPassword } = parsed.data;

    const isValid = await verifyUserPassword(user.id, currentPassword);
    if (!isValid) {
      res.status(400).json({ error: 'Current password is incorrect' });
      return;
    }

    const newHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.account.updateMany({
        where: { userId: user.id, providerId: 'credential' },
        data: { password: newHash },
      }),
      // Invalidate all other sessions
      prisma.session.deleteMany({
        where: { userId: user.id, id: { not: session.id } },
      }),
    ]);

    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to change password');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/account/change-email ─────────────────────────────────────────

/**
 * Initiates an email change. Sends verification email to the new address.
 * The email is not changed until the verification link is clicked.
 */
router.post('/change-email', requireAuth, async (req, res) => {
  const { user } = req as AuthenticatedRequest;

  try {
    const parsed = changeEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { newEmail, password } = parsed.data;

    const isValid = await verifyUserPassword(user.id, password);
    if (!isValid) {
      res.status(400).json({ error: 'Password is incorrect' });
      return;
    }

    // Check if email is already in use
    const existingUser = await prisma.user.findUnique({ where: { email: newEmail } });
    if (existingUser) {
      res.status(400).json({ error: 'This email address is already in use' });
      return;
    }

    // Generate verification token
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + EMAIL_CHANGE_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        pendingEmail: newEmail,
        pendingEmailToken: tokenHash,
        pendingEmailExpiresAt: expiresAt,
      },
    });

    // Determine the correct frontend URL
    const webUrl = process.env.WEB_URL || 'http://localhost:3001';
    const verifyUrl = `${webUrl}/account/verify-email?token=${token}`;

    await sendEmail({
      to: newEmail,
      subject: 'Verify Your New Email Address - Spectra OS',
      html: `
        <h2>Verify Your New Email</h2>
        <p>You requested to change your email address for your Spectra OS account.</p>
        <p>Click the link below to verify your new email address:</p>
        <a href="${verifyUrl}">Verify Email</a>
        <p>This link expires in ${EMAIL_CHANGE_TOKEN_EXPIRY_HOURS} hours.</p>
        <p>If you did not request this change, you can safely ignore this email.</p>
      `,
    });

    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to initiate email change');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/account/verify-email-change ──────────────────────────────────

/**
 * Verifies the email change token and updates the user's email.
 */
router.post('/verify-email-change', requireAuth, async (req, res) => {
  const { user } = req as AuthenticatedRequest;

  try {
    const parsed = verifyEmailChangeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(parsed.data.token).digest('hex');

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        pendingEmail: true,
        pendingEmailToken: true,
        pendingEmailExpiresAt: true,
        employeeId: true,
      },
    });

    if (!dbUser?.pendingEmail || !dbUser.pendingEmailToken || !dbUser.pendingEmailExpiresAt) {
      res.status(400).json({ error: 'No pending email change found' });
      return;
    }

    if (dbUser.pendingEmailToken !== tokenHash) {
      res.status(400).json({ error: 'Invalid verification token' });
      return;
    }

    if (dbUser.pendingEmailExpiresAt < new Date()) {
      // Clean up expired token
      await prisma.user.update({
        where: { id: user.id },
        data: { pendingEmail: null, pendingEmailToken: null, pendingEmailExpiresAt: null },
      });
      res
        .status(400)
        .json({ error: 'Verification link has expired. Please request a new email change.' });
      return;
    }

    // Check email still available
    const existing = await prisma.user.findUnique({ where: { email: dbUser.pendingEmail } });
    if (existing) {
      res.status(400).json({ error: 'This email address is now in use by another account' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          email: dbUser.pendingEmail!,
          pendingEmail: null,
          pendingEmailToken: null,
          pendingEmailExpiresAt: null,
        },
      });
      // Sync to employee if linked
      if (dbUser.employeeId) {
        await tx.employee.update({
          where: { id: dbUser.employeeId },
          data: { companyEmail: dbUser.pendingEmail },
        });
      }
    });

    res.json({ data: { success: true, email: dbUser.pendingEmail } });
  } catch (error) {
    logger.error({ error }, 'Failed to verify email change');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/account/sessions ──────────────────────────────────────────────

/**
 * Lists all active sessions for the authenticated user.
 */
router.get('/sessions', requireAuth, async (req, res) => {
  const { user, session: currentSession } = req as AuthenticatedRequest;

  try {
    const sessions = await prisma.session.findMany({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      orderBy: { updatedAt: 'desc' },
    });

    const data: { sessions: SessionInfo[] } = {
      sessions: sessions.map((s) => {
        const parsed = parseUserAgent(s.userAgent);
        return {
          id: s.id,
          deviceType: parsed.deviceType,
          browser: parsed.browser,
          os: parsed.os,
          ipAddress: s.ipAddress,
          lastActive: s.updatedAt.toISOString(),
          createdAt: s.createdAt.toISOString(),
          isCurrent: s.id === currentSession.id,
          rememberMe: s.rememberMe,
        };
      }),
    };

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch sessions');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DELETE /api/account/sessions/:sessionId ────────────────────────────────

/**
 * Terminates a specific session. Cannot terminate the current session.
 */
router.delete('/sessions/:sessionId', requireAuth, async (req, res) => {
  const { user, session: currentSession } = req as AuthenticatedRequest;
  const sessionId = req.params.sessionId as string;

  try {
    if (sessionId === currentSession.id) {
      res.status(400).json({ error: 'Cannot terminate your current session from here' });
      return;
    }

    const targetSession = await prisma.session.findFirst({
      where: { id: sessionId, userId: user.id },
    });

    if (!targetSession) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    await prisma.session.delete({ where: { id: sessionId } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to terminate session');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/account/sessions/terminate-all ───────────────────────────────

/**
 * Terminates all sessions except the current one. Requires password confirmation.
 */
router.post('/sessions/terminate-all', requireAuth, async (req, res) => {
  const { user, session: currentSession } = req as AuthenticatedRequest;

  try {
    const parsed = terminateAllSessionsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const isValid = await verifyUserPassword(user.id, parsed.data.password);
    if (!isValid) {
      res.status(400).json({ error: 'Password is incorrect' });
      return;
    }

    const result = await prisma.session.deleteMany({
      where: { userId: user.id, id: { not: currentSession.id } },
    });

    res.json({ data: { success: true, terminatedCount: result.count } });
  } catch (error) {
    logger.error({ error }, 'Failed to terminate all sessions');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/account/notification-preferences ──────────────────────────────

/**
 * Returns the user's notification preferences (email digest frequency).
 */
router.get('/notification-preferences', requireAuth, async (req, res) => {
  const { user } = req as AuthenticatedRequest;

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { emailDigestFrequency: true, emailDigestTime: true },
    });

    res.json({
      data: {
        emailDigestFrequency: dbUser?.emailDigestFrequency ?? 'daily',
        emailDigestTime: dbUser?.emailDigestTime ?? '08:00',
      },
    });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch notification preferences');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PUT /api/account/notification-preferences ──────────────────────────────

/**
 * Updates the user's notification preferences.
 */
router.put('/notification-preferences', requireAuth, async (req, res) => {
  const { user } = req as AuthenticatedRequest;

  try {
    const parsed = updateNotificationPreferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const updateData: Record<string, unknown> = {
      emailDigestFrequency: parsed.data.emailDigestFrequency,
    };
    if (parsed.data.emailDigestTime !== undefined) {
      updateData.emailDigestTime = parsed.data.emailDigestTime;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: updateData,
    });

    res.json({
      data: {
        emailDigestFrequency: parsed.data.emailDigestFrequency,
        emailDigestTime: parsed.data.emailDigestTime,
      },
    });
  } catch (error) {
    logger.error({ error }, 'Failed to update notification preferences');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/account/pto-summary ───────────────────────────────────────────

/**
 * Returns the user's PTO balances from their employee record.
 */
router.get('/pto-summary', requireAuth, async (req, res) => {
  const { user } = req as AuthenticatedRequest;

  try {
    if (!user.employeeId) {
      res.json({
        data: {
          ptoVacationHours: null,
          ptoHolidayHours: null,
          ptoSickHours: null,
          ptoPersonalHours: null,
          ptoVacationDays: null,
          ptoHolidayDays: null,
          ptoSickDays: null,
          ptoPersonalDays: null,
        },
      });
      return;
    }

    const employee = await prisma.employee.findUnique({
      where: { id: user.employeeId },
      select: {
        ptoVacationHours: true,
        ptoHolidayHours: true,
        ptoSickHours: true,
        ptoPersonalHours: true,
        ptoVacationDays: true,
        ptoHolidayDays: true,
        ptoSickDays: true,
        ptoPersonalDays: true,
      },
    });

    res.json({ data: employee });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch PTO summary');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/account/timesheet-summary ─────────────────────────────────────

/**
 * Returns the user's recent timesheet history.
 */
router.get('/timesheet-summary', requireAuth, async (req, res) => {
  const { user } = req as AuthenticatedRequest;

  try {
    const timesheets = await prisma.timeSheet.findMany({
      where: { createdByUserId: user.id },
      orderBy: { weekStartDate: 'desc' },
      take: 10,
      include: {
        entries: {
          select: {
            standardTimeHours: true,
            overtimeHours: true,
            doubleTimeHours: true,
            ptoVacationHours: true,
            ptoHolidayHours: true,
            ptoSickHours: true,
            ptoPersonalHours: true,
          },
        },
      },
    });

    const data: { timesheets: TimesheetSummaryEntry[] } = {
      timesheets: timesheets.map((ts) => {
        const totalHours = ts.entries.reduce(
          (sum, e) =>
            sum +
            e.standardTimeHours +
            e.overtimeHours +
            e.doubleTimeHours +
            e.ptoVacationHours +
            e.ptoHolidayHours +
            e.ptoSickHours +
            e.ptoPersonalHours,
          0,
        );
        return {
          id: ts.id,
          weekStartDate: ts.weekStartDate.toISOString(),
          status: ts.status,
          totalHours,
          createdAt: ts.createdAt.toISOString(),
        };
      }),
    };

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch timesheet summary');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
