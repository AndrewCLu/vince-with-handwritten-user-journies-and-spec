import type { Request, Response, NextFunction } from 'express';
import { auth } from '../lib/auth.js';
import { fromNodeHeaders } from 'better-auth/node';
import { logger } from '../lib/logging.js';
import { prisma } from '../lib/prisma.js';

export interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    name: string;
    email: string;
    employeeId: number | null;
  };
  session: {
    id: string;
    userId: string;
  };
}

/**
 * Middleware that requires a valid session. Attaches user and session to request.
 * Rejects requests from users whose linked employee is inactive.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const employeeId = (session.user as { employeeId?: number }).employeeId ?? null;

    // Block inactive employees
    if (employeeId) {
      const employee = await prisma.employee.findUnique({
        where: { id: employeeId },
        select: { isActive: true },
      });
      if (employee && !employee.isActive) {
        res.status(403).json({ error: 'Account is deactivated' });
        return;
      }
    }

    (req as AuthenticatedRequest).user = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      employeeId,
    };
    (req as AuthenticatedRequest).session = {
      id: session.session.id,
      userId: session.session.userId,
    };

    next();
  } catch (error) {
    logger.error({ error }, 'Auth middleware error');
    res.status(401).json({ error: 'Unauthorized' });
  }
}
