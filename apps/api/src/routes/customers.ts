import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { createAlert } from '../lib/alerts.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requirePermissions, requireAnyPermission } from '../middleware/permissions.js';
import {
  createCustomerSchema,
  updateCustomerSchema,
  PERMISSIONS,
  getFullName,
} from '@spectra/shared';

/** Permission to view customers list/detail */
const CUSTOMER_VIEW_PERMISSIONS = [PERMISSIONS.CUSTOMERS_VIEW] as const;

const router = Router();

function getCustomerUniqueConstraintMessage(error: unknown): string | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return null;
  }

  const target = Array.isArray(error.meta?.target) ? error.meta.target : [];
  if (target.includes('customerNumber')) {
    return 'A customer with this customer number already exists';
  }

  return null;
}

/**
 * GET /api/customers
 * Returns a list of customers.
 * By default, only active customers are returned. Pass `includeArchived=true` to include archived (inactive) customers.
 * Permission: projects:view or customers:create
 */
router.get(
  '/',
  requireAuth,
  requireAnyPermission([...CUSTOMER_VIEW_PERMISSIONS]),
  async (req, res) => {
    try {
      const includeArchived = req.query.includeArchived === 'true';
      const customers = await prisma.customer.findMany({
        where: includeArchived ? {} : { isActive: true },
        orderBy: { customerNumber: 'asc' },
      });
      const data = customers.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      }));
      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch customers');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/customers/:id
 * Returns customer detail with representatives and projects.
 * Permission: projects:view or customers:create
 */
router.get(
  '/:id',
  requireAuth,
  requireAnyPermission([...CUSTOMER_VIEW_PERMISSIONS]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid customer ID' });
        return;
      }

      const customer = await prisma.customer.findUnique({
        where: { id },
        include: {
          representatives: true,
          spectraRepresentatives: {
            include: {
              employee: {
                select: {
                  name: true,
                  lastName: true,
                  companyEmail: true,
                  department: { select: { name: true } },
                },
              },
            },
          },
          projects: {
            select: {
              id: true,
              name: true,
              jobNumber: true,
              startDate: true,
              completionDeadline: true,
              isCompleted: true,
              jobStatus: true,
              isRecurringBilling: true,
              pencilCopyMonthlyDate: true,
              invoiceMonthlyDate: true,
            },
          },
        },
      });

      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }

      const data = {
        id: customer.id,
        name: customer.name,
        customerNumber: customer.customerNumber,
        address: customer.address,
        pointOfContactId: customer.pointOfContactId,
        isActive: customer.isActive,
        representatives: customer.representatives.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        spectraRepresentatives: customer.spectraRepresentatives.map((sr: any) => ({
          id: sr.id,
          employeeId: sr.employeeId,
          employeeName: getFullName(sr.employee),
          employeeFirstName: sr.employee.name,
          employeeLastName: sr.employee.lastName ?? '',
          employeeEmail: sr.employee.companyEmail ?? null,
          departmentName: sr.employee.department?.name ?? null,
        })),
        projects: customer.projects.map((p) => ({
          id: p.id,
          name: p.name,
          jobNumber: p.jobNumber,
          startDate: p.startDate?.toISOString() ?? null,
          completionDeadline: p.completionDeadline?.toISOString() ?? null,
          isCompleted: p.isCompleted,
          jobStatus: p.jobStatus,
          isRecurringBilling: p.isRecurringBilling,
          pencilCopyMonthlyDate: p.pencilCopyMonthlyDate,
          invoiceMonthlyDate: p.invoiceMonthlyDate,
        })),
        createdAt: customer.createdAt.toISOString(),
      };

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch customer detail');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/customers/:id/representatives
 * Returns all customer representatives.
 * Permission: projects:view or customers:create
 */
router.get(
  '/:id/representatives',
  requireAuth,
  requireAnyPermission([...CUSTOMER_VIEW_PERMISSIONS]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid customer ID' });
        return;
      }

      const representatives = await prisma.customerRepresentative.findMany({
        where: { customerId: id },
        orderBy: { name: 'asc' },
      });

      const data = representatives.map((r) => ({
        id: r.id,
        customerId: r.customerId,
        name: r.name,
        email: r.email,
        phoneNumber: r.phoneNumber,
        canSignTm: r.canSignTm,
        canReceiveTmEmail: r.canReceiveTmEmail,
        createdAt: r.createdAt.toISOString(),
      }));

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch customer representatives');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/customers
 * Creates a new customer with optional representatives.
 * Permission: customers:create
 */
router.post(
  '/',
  requireAuth,
  requirePermissions([PERMISSIONS.CUSTOMERS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const parsed = createCustomerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const { representatives, spectraRepresentativeIds, ...customerData } = parsed.data;
      const normalizedName = customerData.name.trim();

      const existingCustomerWithName = await prisma.customer.findFirst({
        where: { name: { equals: normalizedName, mode: 'insensitive' } },
        select: { id: true },
      });
      if (existingCustomerWithName) {
        res.status(409).json({ error: 'A customer with this company name already exists' });
        return;
      }

      const customer = await prisma.$transaction(async (tx) => {
        const created = await tx.customer.create({
          data: {
            ...customerData,
            name: normalizedName,
            representatives: representatives?.length
              ? {
                  create: representatives,
                }
              : undefined,
          },
          include: {
            representatives: true,
          },
        });

        if (spectraRepresentativeIds?.length) {
          await tx.customerSpectraRepresentative.createMany({
            data: spectraRepresentativeIds.map((employeeId) => ({
              customerId: created.id,
              employeeId,
            })),
          });
        }

        return created;
      });

      // Create alert for admin and office users (excludes creator via alert service)
      try {
        const recipients = await prisma.employeePermission.findMany({
          where: { permissionName: { in: [PERMISSIONS.ALERTS_VIEW, PERMISSIONS.APPROVALS_VIEW] } },
          select: { employee: { select: { userId: true } } },
        });
        const userIds = [
          ...new Set(
            recipients.map((r) => r.employee.userId).filter((id): id is string => id !== null),
          ),
        ];
        if (userIds.length > 0) {
          await createAlert({
            type: 'NEW_CUSTOMER_CREATED',
            title: `New customer created: ${customer.name}`,
            message: `Customer "${customer.name}" has been added.`,
            linkUrl: `/projects/customers/${customer.id}`,
            createdByUserId: (req as AuthenticatedRequest).user.id,
            recipientUserIds: userIds,
          });
        }
      } catch (alertError) {
        logger.error({ error: alertError }, 'Failed to create new customer alert');
      }

      res.status(201).json({
        data: {
          ...customer,
          representatives: customer.representatives.map((r) => ({
            ...r,
            createdAt: r.createdAt.toISOString(),
          })),
          createdAt: customer.createdAt.toISOString(),
        },
      });
    } catch (error) {
      const uniqueConstraintMessage = getCustomerUniqueConstraintMessage(error);
      if (uniqueConstraintMessage) {
        logger.warn({ error }, 'Duplicate customer create request');
        res.status(409).json({ error: uniqueConstraintMessage });
        return;
      }

      logger.error({ error }, 'Failed to create customer');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/customers/:id
 * Updates a customer.
 * Permission: customers:create
 */
router.put(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.CUSTOMERS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid customer ID' });
        return;
      }

      const parsed = updateCustomerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const normalizedInput = parsed.data.name
        ? { ...parsed.data, name: parsed.data.name.trim() }
        : parsed.data;
      const { representatives, spectraRepresentativeIds, ...customerData } = normalizedInput;

      if (customerData.name) {
        const existingCustomerWithName = await prisma.customer.findFirst({
          where: {
            id: { not: id },
            name: { equals: customerData.name, mode: 'insensitive' },
          },
          select: { id: true },
        });
        if (existingCustomerWithName) {
          res.status(409).json({ error: 'A customer with this company name already exists' });
          return;
        }
      }

      const customer = await prisma.$transaction(async (tx) => {
        if (representatives !== undefined) {
          await tx.customerRepresentative.deleteMany({ where: { customerId: id } });
          if (representatives.length > 0) {
            await tx.customerRepresentative.createMany({
              data: representatives.map((r) => ({ ...r, customerId: id })),
            });
          }
        }

        if (spectraRepresentativeIds !== undefined) {
          await tx.customerSpectraRepresentative.deleteMany({
            where: { customerId: id },
          });
          if (spectraRepresentativeIds.length > 0) {
            await tx.customerSpectraRepresentative.createMany({
              data: spectraRepresentativeIds.map((employeeId) => ({
                customerId: id,
                employeeId,
              })),
            });
          }
        }

        return tx.customer.update({
          where: { id },
          data: customerData,
          include: { representatives: true },
        });
      });

      res.json({
        data: {
          ...customer,
          representatives: customer.representatives.map((r) => ({
            ...r,
            createdAt: r.createdAt.toISOString(),
          })),
          createdAt: customer.createdAt.toISOString(),
        },
      });
    } catch (error) {
      const uniqueConstraintMessage = getCustomerUniqueConstraintMessage(error);
      if (uniqueConstraintMessage) {
        logger.warn({ error }, 'Duplicate customer update request');
        res.status(409).json({ error: uniqueConstraintMessage });
        return;
      }

      logger.error({ error }, 'Failed to update customer');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/customers/:id
 * Deletes a customer.
 * Permission: customers:create
 */
router.delete(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.CUSTOMERS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid customer ID' });
        return;
      }

      await prisma.customer.delete({ where: { id } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete customer');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
