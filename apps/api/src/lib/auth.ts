import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { expo } from '@better-auth/expo';
import { prisma } from './prisma.js';
import { sendEmail } from './email.js';
import { logger } from './logging.js';
import {
  LOGIN_LOCKOUT_THRESHOLD,
  LOGIN_LOCKOUT_DURATION_MINUTES,
  PASSWORD_RESET_RATE_LIMIT,
} from '@spectra/shared';

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL || process.env.API_URL || 'http://localhost:4000',
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  plugins: [expo()],
  rateLimit: {
    enabled: false,
  },
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
      // Rate limit: max PASSWORD_RESET_RATE_LIMIT requests per email per hour
      try {
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        const recentResets = await prisma.verification.count({
          where: {
            identifier: user.email,
            createdAt: { gte: oneHourAgo },
          },
        });
        if (recentResets >= PASSWORD_RESET_RATE_LIMIT) {
          logger.warn(
            { email: user.email, count: recentResets },
            'Password reset rate limit exceeded',
          );
          throw new Error('Too many password reset requests. Please try again later.');
        }
      } catch (error) {
        logger.error({ error }, 'Failed to check password reset rate limit');
        // Continue sending even if rate limit check fails
      }

      await sendEmail({
        to: user.email,
        subject: 'Reset Your Password - Spectra OS',
        html: `
          <h2>Reset Your Password</h2>
          <p>Click the link below to reset your password:</p>
          <a href="${url}">Reset Password</a>
          <p>This link expires in 1 hour.</p>
        `,
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 365, // 1 year
    updateAge: 60 * 60 * 24, // 1 day sliding window
    additionalFields: {
      rememberMe: {
        type: 'boolean',
        required: false,
      },
    },
  },
  user: {
    additionalFields: {
      employeeId: {
        type: 'number',
        required: false,
      },
    },
  },
  advanced: {
    crossSubDomainCookies: {
      enabled: process.env.NODE_ENV === 'production',
      domain: process.env.AUTH_COOKIE_DOMAIN || undefined,
    },
  },
  trustedOrigins: (request?: Request) => {
    const origins: (string | null | undefined)[] = [
      process.env.WEB_URL || 'http://localhost:3000',
      process.env.PWA_URL || 'http://localhost:3002',
      'spectra://',
    ];
    // In development, allow local network IPs for mobile testing
    if (process.env.NODE_ENV !== 'production' && request) {
      const origin = request.headers.get('origin');
      if (
        origin?.match(
          /^https?:\/\/(localhost|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/,
        )
      ) {
        origins.push(origin);
      }
    }
    return origins;
  },
  hooks: {
    before: createBeforeHook(),
    after: createAfterHook(),
  },
});

function createBeforeHook() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return async (ctx: any) => {
    // ─── Sign-up: validate invite code ─────────────────────────
    if (ctx.path === '/sign-up/email') {
      const body = ctx.body as { inviteCode?: string; email?: string } | undefined;
      const inviteCode = body?.inviteCode;

      if (!inviteCode) {
        throw new Error('Invite code is required');
      }

      const invitation = await prisma.employeeInvitation.findUnique({
        where: { id: inviteCode },
      });

      if (!invitation || !invitation.isActive || invitation.isRedeemed) {
        throw new Error('Invalid or expired invite code');
      }

      if (invitation.email !== body?.email) {
        throw new Error('Email does not match invitation');
      }
    }

    // ─── Sign-in: check lockout and deactivation ───────────────
    if (ctx.path === '/sign-in/email') {
      const body = ctx.body as { email?: string } | undefined;
      const email = body?.email;
      if (!email) return;

      try {
        const user = await prisma.user.findUnique({
          where: { email },
          select: {
            lockedUntil: true,
            employeeId: true,
          },
        });

        if (!user) return; // Let BetterAuth handle "user not found"

        // Check account lockout
        if (user.lockedUntil && user.lockedUntil > new Date()) {
          const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / (60 * 1000));
          throw new Error(
            `Account temporarily locked due to too many failed login attempts. Try again in ${minutesLeft} minute${minutesLeft === 1 ? '' : 's'}.`,
          );
        }

        // Check if employee is deactivated
        if (user.employeeId) {
          const employee = await prisma.employee.findUnique({
            where: { id: user.employeeId },
            select: { isActive: true },
          });
          if (employee && !employee.isActive) {
            throw new Error(
              'Your account has been deactivated. Please contact your administrator.',
            );
          }
        }
      } catch (error) {
        if (
          error instanceof Error &&
          (error.message.includes('locked') || error.message.includes('deactivated'))
        ) {
          throw error;
        }
        logger.error({ error }, 'Error checking login security');
      }
    }
  };
}

function createAfterHook() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return async (ctx: any) => {
    // ─── Sign-in: track login attempts & remember me ───────────
    if (ctx.path === '/sign-in/email') {
      const body = ctx.body as { email?: string; rememberMe?: boolean } | undefined;
      const email = body?.email;
      if (!email) return {};

      const returned = ctx.context?.returned as unknown;
      const isSuccess = returned instanceof Response ? returned.status === 200 : !!returned;

      try {
        const user = await prisma.user.findUnique({
          where: { email },
          select: { id: true, failedLoginAttempts: true },
        });
        if (!user) return {};

        if (isSuccess) {
          // Reset failed attempts and record login time
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: 0,
              lockedUntil: null,
              lastLoginAt: new Date(),
            },
          });

          // Handle Remember Me: adjust session expiry
          let responseBody: Record<string, unknown> | null = null;
          if (returned instanceof Response) {
            try {
              responseBody = (await returned.clone().json()) as Record<string, unknown>;
            } catch {
              responseBody = null;
            }
          } else if (typeof returned === 'object' && returned !== null) {
            responseBody = returned as Record<string, unknown>;
          }

          if (responseBody) {
            const sessionObj =
              (responseBody.session as { id?: string } | undefined) ||
              (responseBody as { id?: string });
            const sessionId = sessionObj?.id;

            if (sessionId) {
              const rememberMe = body?.rememberMe ?? false;
              const expiresAt = rememberMe
                ? new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000) // effectively forever
                : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

              await prisma.session.update({
                where: { id: sessionId },
                data: { rememberMe, expiresAt },
              });
            }
          }
        } else {
          // Failed login — increment counter
          const newCount = user.failedLoginAttempts + 1;
          const updates: Record<string, unknown> = {
            failedLoginAttempts: newCount,
          };

          if (newCount >= LOGIN_LOCKOUT_THRESHOLD) {
            updates.lockedUntil = new Date(Date.now() + LOGIN_LOCKOUT_DURATION_MINUTES * 60 * 1000);

            // Send lockout notification email
            sendEmail({
              to: email,
              subject: 'Account Locked - Spectra OS',
              html: `
                <h2>Account Locked</h2>
                <p>Your Spectra OS account has been temporarily locked due to ${LOGIN_LOCKOUT_THRESHOLD} consecutive failed login attempts.</p>
                <p>Your account will be automatically unlocked in ${LOGIN_LOCKOUT_DURATION_MINUTES} minutes.</p>
                <p>If you did not attempt to sign in, please contact your administrator immediately.</p>
              `,
            }).catch((err) => {
              logger.error({ error: err }, 'Failed to send account lockout email');
            });
          }

          await prisma.user.update({
            where: { id: user.id },
            data: updates,
          });
        }
      } catch (error) {
        logger.error({ error, email }, 'Error in sign-in after hook');
      }

      return {};
    }

    // ─── Sign-up: link employee record ─────────────────────────
    if (ctx.path !== '/sign-up/email') return {};

    const body = ctx.body as { inviteCode?: string } | undefined;
    const inviteCode = body?.inviteCode;
    if (!inviteCode) return {};

    const returned = ctx.context?.returned as unknown;
    if (!returned) return {};

    let responseBody: Record<string, unknown> | null = null;
    if (returned instanceof Response) {
      if (returned.status !== 200) return {};
      try {
        responseBody = (await returned.clone().json()) as Record<string, unknown>;
      } catch {
        responseBody = null;
      }
    } else if (typeof returned === 'object' && returned !== null) {
      responseBody = returned as Record<string, unknown>;
    }

    if (!responseBody) return {};

    const userId =
      (responseBody.user as { id?: string } | undefined)?.id ||
      (responseBody as { id?: string }).id ||
      (responseBody.token as { user?: { id?: string } } | undefined)?.user?.id;
    if (!userId) {
      logger.warn(
        {
          inviteCode,
          responseKeys: Object.keys(responseBody),
        },
        'Could not extract userId from sign-up response',
      );
      return {};
    }

    try {
      const invitation = await prisma.employeeInvitation.findUnique({
        where: { id: inviteCode },
      });

      if (!invitation) return {};

      await prisma.$transaction([
        prisma.employee.update({
          where: { id: invitation.employeeId },
          data: { userId },
        }),
        prisma.user.update({
          where: { id: userId },
          data: { employeeId: invitation.employeeId },
        }),
        prisma.employeeInvitation.update({
          where: { id: inviteCode },
          data: { isRedeemed: true, isActive: false },
        }),
      ]);
    } catch (error) {
      logger.error({ error, inviteCode, userId }, 'Failed to link employee after sign-up');
    }

    return {};
  };
}
