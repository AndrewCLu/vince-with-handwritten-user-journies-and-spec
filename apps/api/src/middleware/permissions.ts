import type { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './auth.js';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';

/**
 * Middleware that checks if the authenticated user has all of the required permissions.
 * Workspace Owners bypass permission checks and are always granted access.
 * Must be used after requireAuth middleware.
 */
export function requirePermissions(permissions: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthenticatedRequest;

    if (!authReq.user?.employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    try {
      const employee = await prisma.employee.findUnique({
        where: { id: authReq.user.employeeId },
        select: { isWorkspaceOwner: true },
      });

      // Workspace Owner bypasses all permission checks
      if (employee?.isWorkspaceOwner) {
        next();
        return;
      }

      const employeePermissions = await prisma.employeePermission.findMany({
        where: { employeeId: authReq.user.employeeId },
        select: { permissionName: true },
      });

      const userPermissions = new Set(employeePermissions.map((p) => p.permissionName));
      const hasAllPermissions = permissions.every((p) => userPermissions.has(p));

      if (!hasAllPermissions) {
        res.status(403).json({ error: 'Insufficient permissions' });
        return;
      }

      next();
    } catch (error) {
      logger.error({ error, employeeId: authReq.user.employeeId }, 'Permission check failed');
      res.status(500).json({ error: 'Internal server error' });
    }
  };
}

/**
 * Middleware that checks if the user has at least one of the required permissions.
 * Workspace Owners bypass permission checks and are always granted access.
 */
export function requireAnyPermission(permissions: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthenticatedRequest;

    if (!authReq.user?.employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    try {
      const employee = await prisma.employee.findUnique({
        where: { id: authReq.user.employeeId },
        select: { isWorkspaceOwner: true },
      });

      // Workspace Owner bypasses all permission checks
      if (employee?.isWorkspaceOwner) {
        next();
        return;
      }

      const employeePermissions = await prisma.employeePermission.findMany({
        where: { employeeId: authReq.user.employeeId },
        select: { permissionName: true },
      });

      const userPermissions = new Set(employeePermissions.map((p) => p.permissionName));
      const hasAnyPermission = permissions.some((p) => userPermissions.has(p));

      if (!hasAnyPermission) {
        res.status(403).json({ error: 'Insufficient permissions' });
        return;
      }

      next();
    } catch (error) {
      logger.error({ error, employeeId: authReq.user.employeeId }, 'Permission check failed');
      res.status(500).json({ error: 'Internal server error' });
    }
  };
}

/**
 * Gets the permissions for a given employee.
 */
export async function getEmployeePermissions(employeeId: number): Promise<Set<string>> {
  const permissions = await prisma.employeePermission.findMany({
    where: { employeeId },
    select: { permissionName: true },
  });
  return new Set(permissions.map((p) => p.permissionName));
}

/**
 * Checks if an employee is the workspace owner.
 */
export async function isWorkspaceOwner(employeeId: number): Promise<boolean> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { isWorkspaceOwner: true },
  });
  return employee?.isWorkspaceOwner ?? false;
}
