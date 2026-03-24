import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  requireAnyPermission,
  requirePermissions,
  isWorkspaceOwner,
} from '../middleware/permissions.js';
import {
  updateUserPermissionsSchema,
  transferOwnershipSchema,
  updateTmDefaultRecipientsSchema,
  updateCompanyInfoSchema,
  upsertQbAccountMappingSchema,
  updateBenefitLineItemSchema,
  PERMISSIONS,
  type AdminUserInfo,
  type HomeBaseResponse,
  type PayClassificationResponse,
  type BenefitsResponse,
  type BenefitLineItemResponse,
  type TmDefaultRecipientsResponse,
  type CompanyInfoResponse,
  type QbAccountMappingResponse,
  type DepartmentResponse,
  createDepartmentSchema,
  updateDepartmentSchema,
  getFullName,
} from '@spectra/shared';

const router = Router();

const EMPLOYEE_MANAGER_REFERENCE_PERMISSIONS = [
  PERMISSIONS.EMPLOYEES_CREATE_FIELD,
  PERMISSIONS.EMPLOYEES_CREATE_OFFICE,
  PERMISSIONS.PROJECTS_CREATE_EDIT,
  PERMISSIONS.PAYROLL_VIEW,
  PERMISSIONS.ADMIN_MANAGE_HOME_BASES,
  PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS,
  PERMISSIONS.ADMIN_MANAGE_BENEFITS,
  PERMISSIONS.ADMIN_MANAGE_DEPARTMENTS,
];

// ─── Zod schemas for admin CRUD (not exported from shared since these are admin-only) ───

const createHomeBaseSchema = z.object({
  title: z.string().min(1),
  isActive: z.boolean().default(true),
});

const updateHomeBaseSchema = createHomeBaseSchema.partial();

const createPayClassificationSchema = z.object({
  homeBaseId: z.string().uuid(),
  title: z.string().min(1),
  isSalary: z.boolean().default(false),
  hourlyRate: z.number().min(0),
  isActive: z.boolean().default(true),
});

const updatePayClassificationSchema = createPayClassificationSchema.partial();

const createBenefitLineItemSchema = z.object({
  title: z.string().min(1),
  isDeduction: z.boolean().default(false),
  isHourly: z.boolean().default(true),
  hourlyRate: z.number().nullable().optional(),
  percentage: z.number().nullable().optional(),
});

const createBenefitsSchema = z.object({
  title: z.string().min(1),
  isActive: z.boolean().default(true),
  lineItems: z.array(createBenefitLineItemSchema).optional(),
});

const updateBenefitsSchema = createBenefitsSchema.partial();

/**
 * GET /api/admin/users
 * Returns admin data: users with permissions.
 * By default, only active employees are returned.
 * @query includeInactive - If 'true', includes inactive (soft-deleted) employees.
 * Permission: employees:manage_permissions or admin:manage_users
 */
router.get(
  '/users',
  requireAuth,
  requireAnyPermission([PERMISSIONS.ADMIN_MANAGE_USERS]),
  async (req, res) => {
    try {
      const includeInactive = req.query.includeInactive === 'true';
      const employees = await prisma.employee.findMany({
        where: includeInactive ? undefined : { isActive: true },
        include: {
          user: { select: { id: true } },
          permissions: { select: { permissionName: true } },
        },
        orderBy: { name: 'asc' },
      });

      // Find which employees have subordinates (i.e., are supervisors)
      const supervisorIds = await prisma.employee.findMany({
        where: { supervisorId: { not: null }, isActive: true },
        select: { supervisorId: true },
        distinct: ['supervisorId'],
      });
      const supervisorIdSet = new Set(supervisorIds.map((s) => s.supervisorId!));

      const users: AdminUserInfo[] = employees.map((e) => ({
        employeeId: e.id,
        employeeName: getFullName(e),
        employeeFirstName: e.name,
        employeeLastName: e.lastName ?? '',
        employeeNumber: e.employeeNumber,
        userId: e.user?.id ?? null,
        email: e.companyEmail,
        permissions: e.permissions.map((p) => p.permissionName),
        isActive: e.isActive,
        isWorkspaceOwner: e.isWorkspaceOwner,
        isSupervisor: supervisorIdSet.has(e.id),
      }));

      res.json({ data: users });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch admin data');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/admin/update-user-permissions
 * Updates permissions for an employee.
 * Permission: employees:manage_permissions or admin:manage_users
 */
router.post(
  '/update-user-permissions',
  requireAuth,
  requireAnyPermission([PERMISSIONS.ADMIN_MANAGE_USERS]),
  async (req, res) => {
    try {
      const parsed = updateUserPermissionsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const { employeeId, permissions } = parsed.data;

      const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
      if (!employee) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }

      // Cannot edit permissions for the Workspace Owner
      if (await isWorkspaceOwner(employeeId)) {
        res.status(403).json({ error: 'Cannot edit permissions for the Workspace Owner' });
        return;
      }

      // Prevent the last non-Owner user with admin:manage_users from removing that permission
      const hadManagePerms = await prisma.employeePermission.findFirst({
        where: { employeeId, permissionName: PERMISSIONS.ADMIN_MANAGE_USERS },
      });
      if (hadManagePerms && !permissions.includes(PERMISSIONS.ADMIN_MANAGE_USERS)) {
        // Count non-Owner employees who have this permission
        const employeesWithPerm = await prisma.employeePermission.findMany({
          where: { permissionName: PERMISSIONS.ADMIN_MANAGE_USERS },
          select: { employeeId: true },
        });
        // Filter out workspace owners
        let nonOwnerCount = 0;
        for (const ep of employeesWithPerm) {
          if (!(await isWorkspaceOwner(ep.employeeId))) {
            nonOwnerCount++;
          }
        }
        if (nonOwnerCount <= 1) {
          res.status(400).json({
            error: 'last_admin',
            message:
              'You are the only user who can manage permissions. Removing this would lock everyone out.',
          });
          return;
        }
      }

      await prisma.$transaction(async (tx) => {
        // Delete all existing permissions
        await tx.employeePermission.deleteMany({ where: { employeeId } });

        // Create new permissions
        if (permissions.length > 0) {
          await tx.employeePermission.createMany({
            data: permissions.map((permissionName) => ({
              employeeId,
              permissionName,
            })),
          });
        }
      });

      res.json({ data: { success: true, permissions } });
    } catch (error) {
      logger.error({ error }, 'Failed to update user permissions');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/admin/transfer-ownership
 * Transfers workspace ownership to another employee.
 * Only the current workspace owner can do this.
 */
router.post('/transfer-ownership', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  try {
    if (!authReq.user?.employeeId) {
      res.status(403).json({ error: 'No employee profile linked' });
      return;
    }

    // Only the current workspace owner can transfer ownership
    const currentEmployee = await prisma.employee.findUnique({
      where: { id: authReq.user.employeeId },
      select: { isWorkspaceOwner: true },
    });
    if (!currentEmployee?.isWorkspaceOwner) {
      res.status(403).json({ error: 'Only the Workspace Owner can transfer ownership' });
      return;
    }

    const parsed = transferOwnershipSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { newOwnerEmployeeId } = parsed.data;

    if (newOwnerEmployeeId === authReq.user.employeeId) {
      res.status(400).json({ error: 'You are already the Workspace Owner' });
      return;
    }

    const newOwner = await prisma.employee.findUnique({
      where: { id: newOwnerEmployeeId },
      select: { id: true, isActive: true, userId: true },
    });
    if (!newOwner || !newOwner.isActive) {
      res.status(404).json({ error: 'Employee not found or inactive' });
      return;
    }
    if (!newOwner.userId) {
      res.status(400).json({ error: 'Employee must have a linked user account' });
      return;
    }

    await prisma.$transaction([
      prisma.employee.update({
        where: { id: authReq.user.employeeId },
        data: { isWorkspaceOwner: false },
      }),
      prisma.employee.update({
        where: { id: newOwnerEmployeeId },
        data: { isWorkspaceOwner: true },
      }),
    ]);

    // Give new owner all permissions
    const allPerms = (await import('@spectra/shared')).ALL_PERMISSIONS;
    for (const perm of allPerms) {
      await prisma.employeePermission.upsert({
        where: {
          employeeId_permissionName: {
            employeeId: newOwnerEmployeeId,
            permissionName: perm,
          },
        },
        update: {},
        create: { employeeId: newOwnerEmployeeId, permissionName: perm },
      });
    }

    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to transfer ownership');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── HomeBase CRUD ─────────────────────────────────────────────

/**
 * GET /api/admin/home-bases
 * Returns all home bases.
 * Permission: any employee/manager reference permission
 */
router.get(
  '/home-bases',
  requireAuth,
  requireAnyPermission(EMPLOYEE_MANAGER_REFERENCE_PERMISSIONS),
  async (req, res) => {
    try {
      const homeBases = await prisma.homeBase.findMany({
        orderBy: { title: 'asc' },
      });

      const data: HomeBaseResponse[] = homeBases.map((hb) => ({
        id: hb.id,
        title: hb.title,
        isActive: hb.isActive,
        createdAt: hb.createdAt.toISOString(),
      }));

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch home bases');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/admin/home-bases
 * Creates a new home base.
 * Permission: admin:manage_home_bases
 */
router.post(
  '/home-bases',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_HOME_BASES]),
  async (req, res) => {
    try {
      const parsed = createHomeBaseSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const homeBase = await prisma.homeBase.create({ data: parsed.data });

      res.status(201).json({
        data: {
          id: homeBase.id,
          title: homeBase.title,
          isActive: homeBase.isActive,
          createdAt: homeBase.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to create home base');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/admin/home-bases/:id
 * Updates a home base.
 * Permission: admin:manage_home_bases
 */
router.put(
  '/home-bases/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_HOME_BASES]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.homeBase.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Home base not found' });
        return;
      }

      const parsed = updateHomeBaseSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const homeBase = await prisma.homeBase.update({
        where: { id },
        data: parsed.data,
      });

      res.json({
        data: {
          id: homeBase.id,
          title: homeBase.title,
          isActive: homeBase.isActive,
          createdAt: homeBase.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to update home base');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/admin/home-bases/:id
 * Deletes a home base.
 * Permission: admin:manage_home_bases
 */
router.delete(
  '/home-bases/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_HOME_BASES]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.homeBase.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Home base not found' });
        return;
      }

      await prisma.homeBase.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete home base');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── PayClassification CRUD ───────────────────────────────────

/**
 * GET /api/admin/pay-classifications
 * Returns all pay classifications.
 * Permission: any employee/manager reference permission
 */
router.get(
  '/pay-classifications',
  requireAuth,
  requireAnyPermission(EMPLOYEE_MANAGER_REFERENCE_PERMISSIONS),
  async (req, res) => {
    try {
      const classifications = await prisma.payClassification.findMany({
        orderBy: { title: 'asc' },
      });

      const data: PayClassificationResponse[] = classifications.map((pc) => ({
        id: pc.id,
        homeBaseId: pc.homeBaseId,
        title: pc.title,
        isSalary: pc.isSalary,
        hourlyRate: pc.hourlyRate,
        isActive: pc.isActive,
        createdAt: pc.createdAt.toISOString(),
      }));

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch pay classifications');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/admin/pay-classifications
 * Creates a new pay classification.
 * Permission: admin:manage_pay_classifications
 */
router.post(
  '/pay-classifications',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS]),
  async (req, res) => {
    try {
      const parsed = createPayClassificationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const homeBase = await prisma.homeBase.findUnique({
        where: { id: parsed.data.homeBaseId },
      });
      if (!homeBase) {
        res.status(400).json({ error: 'Home base not found' });
        return;
      }

      const classification = await prisma.payClassification.create({
        data: parsed.data,
      });

      res.status(201).json({
        data: {
          id: classification.id,
          homeBaseId: classification.homeBaseId,
          title: classification.title,
          isSalary: classification.isSalary,
          hourlyRate: classification.hourlyRate,
          isActive: classification.isActive,
          createdAt: classification.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to create pay classification');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/admin/pay-classifications/:id
 * Updates a pay classification.
 * Permission: admin:manage_pay_classifications
 */
router.put(
  '/pay-classifications/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.payClassification.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Pay classification not found' });
        return;
      }

      const parsed = updatePayClassificationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const classification = await prisma.payClassification.update({
        where: { id },
        data: parsed.data,
      });

      res.json({
        data: {
          id: classification.id,
          homeBaseId: classification.homeBaseId,
          title: classification.title,
          isSalary: classification.isSalary,
          hourlyRate: classification.hourlyRate,
          isActive: classification.isActive,
          createdAt: classification.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to update pay classification');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/admin/pay-classifications/:id
 * Deletes a pay classification.
 * Permission: admin:manage_pay_classifications
 */
router.delete(
  '/pay-classifications/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.payClassification.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Pay classification not found' });
        return;
      }

      await prisma.payClassification.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete pay classification');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── Benefits CRUD ────────────────────────────────────────────

/**
 * GET /api/admin/benefits
 * Returns all benefits with line items.
 * Permission: any employee/manager reference permission
 */
router.get(
  '/benefits',
  requireAuth,
  requireAnyPermission(EMPLOYEE_MANAGER_REFERENCE_PERMISSIONS),
  async (req, res) => {
    try {
      const benefits = await prisma.benefits.findMany({
        include: { lineItems: true },
        orderBy: { title: 'asc' },
      });

      const data: BenefitsResponse[] = benefits.map((b) => ({
        id: b.id,
        title: b.title,
        isActive: b.isActive,
        lineItems: b.lineItems.map((li) => ({
          id: li.id,
          benefitId: li.benefitId,
          title: li.title,
          isDeduction: li.isDeduction,
          isHourly: li.isHourly,
          hourlyRate: li.hourlyRate,
          percentage: li.percentage,
          createdAt: li.createdAt.toISOString(),
        })),
        createdAt: b.createdAt.toISOString(),
      }));

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch benefits');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/admin/benefits
 * Creates a new benefits package with optional line items.
 * Permission: admin:manage_benefits
 */
router.post(
  '/benefits',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_BENEFITS]),
  async (req, res) => {
    try {
      const parsed = createBenefitsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const { lineItems, ...benefitsData } = parsed.data;

      const benefit = await prisma.benefits.create({
        data: {
          ...benefitsData,
          lineItems: lineItems?.length
            ? {
                create: lineItems.map((li) => ({
                  title: li.title,
                  isDeduction: li.isDeduction,
                  isHourly: li.isHourly,
                  hourlyRate: li.hourlyRate ?? null,
                  percentage: li.percentage ?? null,
                })),
              }
            : undefined,
        },
        include: { lineItems: true },
      });

      const data: BenefitsResponse = {
        id: benefit.id,
        title: benefit.title,
        isActive: benefit.isActive,
        lineItems: benefit.lineItems.map((li) => ({
          id: li.id,
          benefitId: li.benefitId,
          title: li.title,
          isDeduction: li.isDeduction,
          isHourly: li.isHourly,
          hourlyRate: li.hourlyRate,
          percentage: li.percentage,
          createdAt: li.createdAt.toISOString(),
        })),
        createdAt: benefit.createdAt.toISOString(),
      };

      res.status(201).json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to create benefits');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/admin/benefits/:id
 * Updates a benefits package. If lineItems are provided, replaces all line items.
 * Permission: admin:manage_benefits
 */
router.put(
  '/benefits/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_BENEFITS]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.benefits.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Benefits package not found' });
        return;
      }

      const parsed = updateBenefitsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const { lineItems, ...benefitsData } = parsed.data;

      const benefit = await prisma.$transaction(async (tx) => {
        if (lineItems !== undefined) {
          await tx.benefitLineItem.deleteMany({ where: { benefitId: id } });
          if (lineItems.length > 0) {
            await tx.benefitLineItem.createMany({
              data: lineItems.map((li) => ({
                benefitId: id,
                title: li.title,
                isDeduction: li.isDeduction,
                isHourly: li.isHourly,
                hourlyRate: li.hourlyRate ?? null,
                percentage: li.percentage ?? null,
              })),
            });
          }
        }

        return tx.benefits.update({
          where: { id },
          data: benefitsData,
          include: { lineItems: true },
        });
      });

      const data: BenefitsResponse = {
        id: benefit.id,
        title: benefit.title,
        isActive: benefit.isActive,
        lineItems: benefit.lineItems.map((li) => ({
          id: li.id,
          benefitId: li.benefitId,
          title: li.title,
          isDeduction: li.isDeduction,
          isHourly: li.isHourly,
          hourlyRate: li.hourlyRate,
          percentage: li.percentage,
          createdAt: li.createdAt.toISOString(),
        })),
        createdAt: benefit.createdAt.toISOString(),
      };

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to update benefits');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/admin/benefits/:id
 * Deletes a benefits package.
 * Permission: admin:manage_benefits
 */
router.delete(
  '/benefits/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_BENEFITS]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.benefits.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Benefits package not found' });
        return;
      }

      await prisma.benefits.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete benefits');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── Benefit Line Item CRUD ───────────────────────────────────

/**
 * POST /api/admin/benefits/:benefitId/line-items
 * Creates a new line item within a benefits package.
 * Permission: admin:manage_benefits
 * @returns {BenefitLineItemResponse} The created line item
 */
router.post(
  '/benefits/:benefitId/line-items',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_BENEFITS]),
  async (req, res) => {
    try {
      const benefitId = req.params.benefitId as string;

      const existing = await prisma.benefits.findUnique({ where: { id: benefitId } });
      if (!existing) {
        res.status(404).json({ error: 'Benefits package not found' });
        return;
      }

      const parsed = createBenefitLineItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const lineItem = await prisma.benefitLineItem.create({
        data: {
          benefitId,
          title: parsed.data.title,
          isDeduction: parsed.data.isDeduction,
          isHourly: parsed.data.isHourly,
          hourlyRate: parsed.data.hourlyRate ?? null,
          percentage: parsed.data.percentage ?? null,
        },
      });

      res.status(201).json({
        data: {
          id: lineItem.id,
          benefitId: lineItem.benefitId,
          title: lineItem.title,
          isDeduction: lineItem.isDeduction,
          isHourly: lineItem.isHourly,
          hourlyRate: lineItem.hourlyRate,
          percentage: lineItem.percentage,
          createdAt: lineItem.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to create benefit line item');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/admin/benefits/:benefitId/line-items/:id
 * Updates a line item within a benefits package.
 * Permission: admin:manage_benefits
 * @param {string} benefitId - UUID of the parent benefits package
 * @param {string} id - UUID of the line item to update
 * @body {UpdateBenefitLineItemRequest} - Partial fields to update (title, isDeduction, isHourly, hourlyRate, percentage)
 * @returns {BenefitLineItemResponse} The updated line item
 * @error 404 - Benefits package not found, or line item not found within the specified benefit
 * @error 400 - Validation error
 */
router.put(
  '/benefits/:benefitId/line-items/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_BENEFITS]),
  async (req, res) => {
    try {
      const benefitId = req.params.benefitId as string;
      const id = req.params.id as string;

      const existingBenefit = await prisma.benefits.findUnique({ where: { id: benefitId } });
      if (!existingBenefit) {
        res.status(404).json({ error: 'Benefits package not found' });
        return;
      }

      const existingLineItem = await prisma.benefitLineItem.findFirst({
        where: { id, benefitId },
      });
      if (!existingLineItem) {
        res.status(404).json({ error: 'Benefit line item not found' });
        return;
      }

      const parsed = updateBenefitLineItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const lineItem = await prisma.benefitLineItem.update({
        where: { id },
        data: {
          ...(parsed.data.title !== undefined && { title: parsed.data.title }),
          ...(parsed.data.isDeduction !== undefined && { isDeduction: parsed.data.isDeduction }),
          ...(parsed.data.isHourly !== undefined && { isHourly: parsed.data.isHourly }),
          ...(parsed.data.hourlyRate !== undefined && { hourlyRate: parsed.data.hourlyRate }),
          ...(parsed.data.percentage !== undefined && { percentage: parsed.data.percentage }),
        },
      });

      const data: BenefitLineItemResponse = {
        id: lineItem.id,
        benefitId: lineItem.benefitId,
        title: lineItem.title,
        isDeduction: lineItem.isDeduction,
        isHourly: lineItem.isHourly,
        hourlyRate: lineItem.hourlyRate,
        percentage: lineItem.percentage,
        createdAt: lineItem.createdAt.toISOString(),
      };

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to update benefit line item');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/admin/benefits/:benefitId/line-items/:id
 * Deletes a line item from a benefits package.
 * Permission: admin:manage_benefits
 */
router.delete(
  '/benefits/:benefitId/line-items/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_BENEFITS]),
  async (req, res) => {
    try {
      const benefitId = req.params.benefitId as string;
      const id = req.params.id as string;

      const existing = await prisma.benefitLineItem.findFirst({
        where: { id, benefitId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Benefit line item not found' });
        return;
      }

      await prisma.benefitLineItem.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete benefit line item');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── T&M Default Recipients ──────────────────────────────────

/**
 * GET /api/admin/tm-default-recipients
 * Returns the default email recipients for T&M sheets.
 * Permission: admin:manage_users
 */
router.get(
  '/tm-default-recipients',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_USERS]),
  async (req, res) => {
    try {
      const setting = await prisma.adminSetting.findUnique({
        where: { key: 'tm_default_email_recipients' },
      });

      const emails = setting && Array.isArray(setting.value) ? (setting.value as string[]) : [];
      const data: TmDefaultRecipientsResponse = { emails };
      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch T&M default recipients');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/admin/tm-default-recipients
 * Updates the default email recipients for T&M sheets.
 * Permission: admin:manage_users
 */
router.put(
  '/tm-default-recipients',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_USERS]),
  async (req, res) => {
    try {
      const parsed = updateTmDefaultRecipientsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      await prisma.adminSetting.upsert({
        where: { key: 'tm_default_email_recipients' },
        update: { value: parsed.data.emails },
        create: { key: 'tm_default_email_recipients', value: parsed.data.emails },
      });

      const data: TmDefaultRecipientsResponse = { emails: parsed.data.emails };
      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to update T&M default recipients');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── Company Info ──────────────────────────────────────────────

const DEFAULT_COMPANY_INFO: CompanyInfoResponse = {
  name: 'Spectra Electrical Construction LLC',
  address: '2703 Bellows Court\nWilmington, DE 19810',
  phone: '(302) 287-0473',
  website: '',
};

/**
 * GET /api/admin/company-info
 * Returns the company information stored in AdminSetting, or defaults.
 * Permission: admin:manage_users
 */
router.get(
  '/company-info',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_USERS]),
  async (req, res) => {
    try {
      const setting = await prisma.adminSetting.findUnique({
        where: { key: 'company_info' },
      });

      const data: CompanyInfoResponse =
        setting && typeof setting.value === 'object' && setting.value !== null
          ? { ...DEFAULT_COMPANY_INFO, ...(setting.value as Record<string, unknown>) }
          : DEFAULT_COMPANY_INFO;
      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch company info');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/admin/company-info
 * Updates the company information.
 * Permission: admin:manage_users
 */
router.put(
  '/company-info',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_USERS]),
  async (req, res) => {
    try {
      const parsed = updateCompanyInfoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const value = parsed.data;
      await prisma.adminSetting.upsert({
        where: { key: 'company_info' },
        update: { value },
        create: { key: 'company_info', value },
      });

      const data: CompanyInfoResponse = value;
      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to update company info');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── Departments ──────────────────────────────────────────────

/**
 * GET /api/admin/departments
 * Returns all departments.
 * Permission: any employee/manager reference permission
 */
router.get(
  '/departments',
  requireAuth,
  requireAnyPermission(EMPLOYEE_MANAGER_REFERENCE_PERMISSIONS),
  async (req, res) => {
    try {
      const departments = await prisma.department.findMany({
        orderBy: { name: 'asc' },
      });

      const data: DepartmentResponse[] = departments.map((d) => ({
        id: d.id,
        name: d.name,
        isActive: d.isActive,
        createdAt: d.createdAt.toISOString(),
      }));

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch departments');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/admin/departments
 * Creates a new department.
 * Permission: admin:manage_departments
 */
router.post(
  '/departments',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_DEPARTMENTS]),
  async (req, res) => {
    try {
      const parsed = createDepartmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const department = await prisma.department.create({ data: parsed.data });

      res.status(201).json({
        data: {
          id: department.id,
          name: department.name,
          isActive: department.isActive,
          createdAt: department.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to create department');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/admin/departments/:id
 * Updates a department.
 * Permission: admin:manage_departments
 */
router.put(
  '/departments/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_DEPARTMENTS]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.department.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Department not found' });
        return;
      }

      const parsed = updateDepartmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const department = await prisma.department.update({
        where: { id },
        data: parsed.data,
      });

      res.json({
        data: {
          id: department.id,
          name: department.name,
          isActive: department.isActive,
          createdAt: department.createdAt.toISOString(),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to update department');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/admin/departments/:id
 * Deletes a department (only if no employees or QB mappings use it).
 * Permission: admin:manage_departments
 */
router.delete(
  '/departments/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_DEPARTMENTS]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.department.findUnique({
        where: { id },
        include: {
          _count: { select: { employees: true, qbAccountMappings: true } },
        },
      });
      if (!existing) {
        res.status(404).json({ error: 'Department not found' });
        return;
      }

      if (existing._count.employees > 0 || existing._count.qbAccountMappings > 0) {
        res.status(400).json({
          error: 'Cannot delete department that is in use by employees or QB mappings',
        });
        return;
      }

      await prisma.department.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete department');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── QB Account Mappings ────────────────────────────────────

/**
 * GET /api/admin/qb-account-mappings
 * Returns all QB account mappings.
 * Permission: admin:manage_qb_mappings
 */
router.get(
  '/qb-account-mappings',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_QB_MAPPINGS]),
  async (req, res) => {
    try {
      const mappings = await prisma.qbAccountMapping.findMany({
        include: { department: { select: { id: true, name: true } } },
        orderBy: [{ department: { name: 'asc' } }, { accountType: 'asc' }],
      });

      const data: QbAccountMappingResponse[] = mappings.map((m) => ({
        id: m.id,
        departmentId: m.departmentId,
        departmentName: m.department.name,
        accountType: m.accountType,
        accountNumber: m.accountNumber,
        createdAt: m.createdAt.toISOString(),
        updatedAt: m.updatedAt.toISOString(),
      }));

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch QB account mappings');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/admin/qb-account-mappings
 * Creates or updates a QB account mapping (upsert by department + accountType).
 * Permission: admin:manage_qb_mappings
 */
router.post(
  '/qb-account-mappings',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_QB_MAPPINGS]),
  async (req, res) => {
    try {
      const parsed = upsertQbAccountMappingSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const { departmentId, accountType, accountNumber } = parsed.data;

      const dept = await prisma.department.findUnique({ where: { id: departmentId } });
      if (!dept) {
        res.status(400).json({ error: 'Department not found' });
        return;
      }

      const mapping = await prisma.qbAccountMapping.upsert({
        where: {
          departmentId_accountType: { departmentId, accountType },
        },
        update: { accountNumber },
        create: { departmentId, accountType, accountNumber },
      });

      const data: QbAccountMappingResponse = {
        id: mapping.id,
        departmentId: mapping.departmentId,
        departmentName: dept.name,
        accountType: mapping.accountType,
        accountNumber: mapping.accountNumber,
        createdAt: mapping.createdAt.toISOString(),
        updatedAt: mapping.updatedAt.toISOString(),
      };

      res.status(201).json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to upsert QB account mapping');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/admin/qb-account-mappings/:id
 * Deletes a QB account mapping.
 * Permission: admin:manage_qb_mappings
 */
router.delete(
  '/qb-account-mappings/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.ADMIN_MANAGE_QB_MAPPINGS]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const existing = await prisma.qbAccountMapping.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'QB account mapping not found' });
        return;
      }

      await prisma.qbAccountMapping.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete QB account mapping');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
