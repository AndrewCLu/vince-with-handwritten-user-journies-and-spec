import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { sendEmail } from '../lib/email.js';
import { logger } from '../lib/logging.js';
import { createAlert } from '../lib/alerts.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  requireAnyPermission,
  getEmployeePermissions,
  isWorkspaceOwner,
} from '../middleware/permissions.js';
import {
  createEmployeeSchema,
  updateEmployeeSchema,
  updateEmployeeAdministrativeSettingsSchema,
  inviteEmployeeSchema,
  updateEmployeeSupervisorSchema,
  PERMISSIONS,
  ALL_PERMISSIONS,
  type EmployeeFormOptionsResponse,
  type EmployeeAccountStatus,
  getFullName,
} from '@spectra/shared';

const router = Router();

/**
 * GET /api/employees/invitations/:code
 * Returns invitation details (employee name and invitation email) for a valid, active invitation.
 * This is a PUBLIC endpoint (no auth required) — used on the signup page before the user has an account.
 */
router.get('/invitations/:code', async (req, res) => {
  try {
    const code = req.params.code as string;
    if (!code) {
      res.status(400).json({ error: 'Invitation code is required' });
      return;
    }

    const invitation = await prisma.employeeInvitation.findUnique({
      where: { id: code },
      include: { employee: { select: { name: true, lastName: true } } },
    });

    if (!invitation || !invitation.isActive || invitation.isRedeemed) {
      res.status(404).json({ error: 'Invalid or expired invitation' });
      return;
    }

    res.json({ data: { name: getFullName(invitation.employee), email: invitation.email } });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch invitation details');
    res.status(500).json({ error: 'Internal server error' });
  }
});

type EmployeeInvitationStatusSource = {
  userId: string | null;
  invitations: Array<{ isActive: boolean; isRedeemed: boolean }>;
};

function getEmployeeUniqueConstraintMessage(error: unknown): string | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return null;
  }

  const target = Array.isArray(error.meta?.target) ? error.meta.target : [];
  if (target.includes('companyEmail')) {
    return 'An employee with this email already exists';
  }
  if (target.includes('employeeNumber')) {
    return 'An employee with this employee number already exists';
  }

  return null;
}

function getEmployeeAccountStatus(employee: EmployeeInvitationStatusSource): EmployeeAccountStatus {
  if (employee.userId) {
    return 'LINKED';
  }

  const hasActiveInvite = employee.invitations.some(
    (invitation) => invitation.isActive && !invitation.isRedeemed,
  );
  return hasActiveInvite ? 'INVITE_SENT' : 'NOT_INVITED';
}

/**
 * GET /api/employees/me/permissions
 * Returns the current user's permissions, workspace owner status, and supervisor flag.
 * Workspace owners always receive ALL permissions.
 * Any authenticated user can access their own permissions.
 */
router.get('/me/permissions', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;

  if (!authReq.user?.employeeId) {
    res.json({
      data: {
        permissions: [],
        employeeName: authReq.user?.name || '',
        employeeId: 0,
        isSupervisor: false,
        isWorkspaceOwner: false,
      },
    });
    return;
  }

  try {
    const [employee, employeePermissions, subordinateCount] = await Promise.all([
      prisma.employee.findUnique({
        where: { id: authReq.user.employeeId },
        select: { name: true, lastName: true, isWorkspaceOwner: true },
      }),
      prisma.employeePermission.findMany({
        where: { employeeId: authReq.user.employeeId },
        select: { permissionName: true },
      }),
      prisma.employee.count({
        where: { supervisorId: authReq.user.employeeId },
      }),
    ]);

    const isOwner = employee?.isWorkspaceOwner ?? false;

    // Workspace owners always get all permissions
    const permissions = isOwner
      ? (ALL_PERMISSIONS as string[])
      : employeePermissions.map((p) => p.permissionName);

    res.json({
      data: {
        permissions,
        employeeName: employee ? getFullName(employee) : authReq.user.name,
        employeeId: authReq.user.employeeId,
        isSupervisor: subordinateCount > 0,
        isWorkspaceOwner: isOwner,
      },
    });
  } catch (error) {
    logger.error(
      { error, employeeId: authReq.user.employeeId },
      'Failed to fetch user permissions',
    );
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/employees/basic-info
 * Returns basic employee info (name, number, email).
 * Permission: employees:view_tab
 */
router.get(
  '/basic-info',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_VIEW_TAB]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const includeInactive = req.query.includeInactive === 'true';
      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canAccessAll =
        ownerBypass ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL) ||
        userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);

      const whereClause: Record<string, unknown> = {};
      if (!canAccessAll) {
        whereClause.department = { name: 'FIELD' };
      }
      if (!includeInactive) {
        whereClause.isActive = true;
      }

      const employees = await prisma.employee.findMany({
        where: Object.keys(whereClause).length > 0 ? whereClause : undefined,
        select: {
          id: true,
          name: true,
          lastName: true,
          employeeNumber: true,
          companyEmail: true,
          isProjectManager: true,
          defaultHomeBaseId: true,
          defaultPayClassificationId: true,
          defaultBenefitsId: true,
          benefitsAppliedToPto: true,
          additionalHourlyRate: true,
        },
        orderBy: { name: 'asc' },
      });
      res.json({ data: employees });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch employees basic info');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/employees/lookup
 * Returns a minimal list of active employees for use in dropdown menus.
 * Only returns id, name, and employeeNumber — no sensitive data.
 * Accessible to ALL authenticated users (no permission check beyond auth).
 * Supports optional ?search= filter and ?isProjectManager=true filter.
 */
router.get('/lookup', requireAuth, async (req, res) => {
  try {
    const search = (req.query.search as string) || '';
    const isProjectManager = req.query.isProjectManager === 'true';

    const whereClause: Record<string, unknown> = { isActive: true };

    if (search) {
      whereClause.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { employeeNumber: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (isProjectManager) {
      whereClause.isProjectManager = true;
    }

    const employees = await prisma.employee.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        lastName: true,
        employeeNumber: true,
      },
      orderBy: { name: 'asc' },
    });

    res.json({ data: employees });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch employee lookup');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/employees/detailed-info
 * Returns all employee details.
 * Permission: employees:view_tab
 */
router.get(
  '/detailed-info',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_VIEW_TAB]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const includeInactive = req.query.includeInactive === 'true';
      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canAccessAll =
        ownerBypass ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL) ||
        userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);

      const whereClause: Record<string, unknown> = {};
      if (!canAccessAll) {
        whereClause.department = { name: 'FIELD' };
      }
      if (!includeInactive) {
        whereClause.isActive = true;
      }

      const employees = await prisma.employee.findMany({
        where: Object.keys(whereClause).length > 0 ? whereClause : undefined,
        include: {
          department: { select: { id: true, name: true } },
          supervisor: { select: { id: true, name: true, lastName: true } },
          defaultHomeBase: { select: { title: true } },
          defaultPayClassification: { select: { title: true } },
          defaultBenefits: { select: { title: true } },
          permissions: { select: { permissionName: true } },
          invitations: { select: { isActive: true, isRedeemed: true } },
        },
        orderBy: { name: 'asc' },
      });
      // Determine if viewer can see PTO data
      const canSeePto =
        ownerBypass ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL) ||
        userPerms.has(PERMISSIONS.PAYROLL_VIEW) ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_PTO);

      const data = employees.map((employee) => {
        const { invitations, ...employeeData } = employee;
        const mapped: Record<string, unknown> = {
          ...employeeData,
          departmentName: employeeData.department?.name ?? '',
          defaultHomeBaseTitle: employeeData.defaultHomeBase?.title ?? null,
          defaultPayClassificationTitle: employeeData.defaultPayClassification?.title ?? null,
          defaultBenefitsTitle: employeeData.defaultBenefits?.title ?? null,
          permissions: employeeData.permissions.map((permission) => permission.permissionName),
          accountStatus: getEmployeeAccountStatus({
            userId: employeeData.userId,
            invitations,
          }),
          createdAt: employeeData.createdAt.toISOString(),
        };

        // Strip PTO fields for non-privileged viewers (self is not relevant for list endpoint)
        if (!canSeePto) {
          mapped.ptoVacationHours = null;
          mapped.ptoHolidayHours = null;
          mapped.ptoSickHours = null;
          mapped.ptoPersonalHours = null;
          mapped.ptoVacationDays = null;
          mapped.ptoHolidayDays = null;
          mapped.ptoSickDays = null;
          mapped.ptoPersonalDays = null;
        }

        return mapped;
      });
      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch employees detailed info');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/employees/form-options
 * Returns reference data used by employee create/edit forms.
 * Permission: employees:create_field or employees:create_office
 */
router.get(
  '/form-options',
  requireAuth,
  requireAnyPermission([
    PERMISSIONS.EMPLOYEES_CREATE_FIELD,
    PERMISSIONS.EMPLOYEES_CREATE_OFFICE,
    PERMISSIONS.PAYROLL_VIEW,
  ]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canAccessAllDepartments =
        ownerBypass ||
        userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE) ||
        userPerms.has(PERMISSIONS.PAYROLL_VIEW);

      const [homeBases, payClassifications, benefits, departments] = await Promise.all([
        prisma.homeBase.findMany({ orderBy: { title: 'asc' } }),
        prisma.payClassification.findMany({ orderBy: { title: 'asc' } }),
        prisma.benefits.findMany({
          include: { lineItems: true },
          orderBy: { title: 'asc' },
        }),
        prisma.department.findMany({
          where: canAccessAllDepartments ? undefined : { name: 'FIELD' },
          orderBy: { name: 'asc' },
        }),
      ]);

      const data: EmployeeFormOptionsResponse = {
        homeBases: homeBases.map((hb) => ({
          id: hb.id,
          title: hb.title,
          isActive: hb.isActive,
          createdAt: hb.createdAt.toISOString(),
        })),
        payClassifications: payClassifications.map((pc) => ({
          id: pc.id,
          homeBaseId: pc.homeBaseId,
          title: pc.title,
          isSalary: pc.isSalary,
          hourlyRate: pc.hourlyRate,
          isActive: pc.isActive,
          createdAt: pc.createdAt.toISOString(),
        })),
        benefits: benefits.map((b) => ({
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
        })),
        departments: departments.map((d) => ({
          id: d.id,
          name: d.name,
          isActive: d.isActive,
          createdAt: d.createdAt.toISOString(),
        })),
      };

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch employee form options');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/employees/:id
 * Returns a single employee with full details.
 * Permission: employees:view_tab
 */
router.get(
  '/:id',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_VIEW_TAB]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid employee ID' });
        return;
      }

      const employee = await prisma.employee.findUnique({
        where: { id },
        include: {
          department: { select: { id: true, name: true } },
          supervisor: { select: { id: true, name: true, lastName: true } },
          defaultHomeBase: { select: { title: true } },
          defaultPayClassification: { select: { title: true } },
          defaultBenefits: { select: { title: true } },
          permissions: { select: { permissionName: true } },
          invitations: { select: { isActive: true, isRedeemed: true } },
        },
      });

      if (!employee) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }

      // Check if user can view this employee
      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canAccessAll =
        ownerBypass ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL) ||
        userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);
      if (!canAccessAll && employee.department?.name !== 'FIELD') {
        res.status(403).json({ error: 'Insufficient permissions to view this employee' });
        return;
      }

      const { invitations, ...employeeData } = employee;
      const data: Record<string, unknown> = {
        ...employeeData,
        departmentName: employeeData.department?.name ?? '',
        defaultHomeBaseTitle: employeeData.defaultHomeBase?.title ?? null,
        defaultPayClassificationTitle: employeeData.defaultPayClassification?.title ?? null,
        defaultBenefitsTitle: employeeData.defaultBenefits?.title ?? null,
        permissions: employeeData.permissions.map((permission) => permission.permissionName),
        accountStatus: getEmployeeAccountStatus({
          userId: employeeData.userId,
          invitations,
        }),
        createdAt: employeeData.createdAt.toISOString(),
      };

      // Strip PTO fields for non-privileged viewers
      const isSelf = authReq.user!.employeeId === id;
      const canSeePto =
        isSelf ||
        ownerBypass ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL) ||
        userPerms.has(PERMISSIONS.PAYROLL_VIEW) ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_PTO);
      if (!canSeePto) {
        data.ptoVacationHours = null;
        data.ptoHolidayHours = null;
        data.ptoSickHours = null;
        data.ptoPersonalHours = null;
        data.ptoVacationDays = null;
        data.ptoHolidayDays = null;
        data.ptoSickDays = null;
        data.ptoPersonalDays = null;
      }

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch employee');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/employees
 * Creates a new employee.
 * Permission: employees:create_field or employees:create_office
 * Users with create_field can only create field employees.
 */
router.post(
  '/',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_CREATE_FIELD, PERMISSIONS.EMPLOYEES_CREATE_OFFICE]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const parsed = createEmployeeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canCreateAll = ownerBypass || userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);
      if (!canCreateAll) {
        const dept = await prisma.department.findUnique({
          where: { id: parsed.data.departmentId },
        });
        if (!dept || dept.name !== 'FIELD') {
          res.status(403).json({ error: 'You can only create field employees' });
          return;
        }
      }

      const employee = await prisma.employee.create({ data: parsed.data });

      // Create alert for users who can view employees tab (excludes creator via alert service)
      try {
        const recipients = await prisma.employeePermission.findMany({
          where: { permissionName: PERMISSIONS.EMPLOYEES_VIEW_TAB },
          select: { employee: { select: { userId: true } } },
        });
        const userIds = [
          ...new Set(
            recipients.map((r) => r.employee.userId).filter((id): id is string => id !== null),
          ),
        ];
        if (userIds.length > 0) {
          await createAlert({
            type: 'NEW_EMPLOYEE_CREATED',
            title: `New employee created: ${getFullName(employee)}`,
            message: `Employee "${getFullName(employee)}" has been added.`,
            linkUrl: `/employees/${employee.id}`,
            createdByUserId: authReq.user.id,
            recipientUserIds: userIds,
          });
        }
      } catch (alertError) {
        logger.error({ error: alertError }, 'Failed to create new employee alert');
      }

      res.status(201).json({ data: employee });
    } catch (error) {
      const uniqueConstraintMessage = getEmployeeUniqueConstraintMessage(error);
      if (uniqueConstraintMessage) {
        logger.warn({ error }, 'Duplicate employee create request');
        res.status(409).json({ error: uniqueConstraintMessage });
        return;
      }

      logger.error({ error }, 'Failed to create employee');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/employees/invite
 * Sends an invitation email to an employee.
 * Permission: employees:create_field or employees:create_office
 */
router.post(
  '/invite',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_CREATE_FIELD, PERMISSIONS.EMPLOYEES_CREATE_OFFICE]),
  async (req, res) => {
    try {
      const parsed = inviteEmployeeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const employee = await prisma.employee.findUnique({
        where: { id: parsed.data.employeeId },
      });
      if (!employee) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }
      if (employee.userId) {
        res.status(400).json({ error: 'Employee already has a user account' });
        return;
      }

      const invitation = await prisma.employeeInvitation.upsert({
        where: { employeeId: parsed.data.employeeId },
        update: { email: parsed.data.email, isActive: true, isRedeemed: false },
        create: {
          employeeId: parsed.data.employeeId,
          email: parsed.data.email,
        },
      });

      const signupUrl = `${process.env.WEB_URL || 'http://localhost:3000'}/signup?inviteCode=${invitation.id}`;

      await sendEmail({
        to: parsed.data.email,
        subject: 'You are invited to Spectra OS',
        html: `
          <h2>Welcome to Spectra OS</h2>
          <p>You have been invited to join Spectra OS. Click below to create your account:</p>
          <a href="${signupUrl}">Create Account</a>
        `,
      });

      res.status(201).json({ data: { invitationId: invitation.id } });
    } catch (error) {
      logger.error({ error }, 'Failed to invite employee');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PUT /api/employees/:id
 * Updates an employee.
 * Permission: employees:create_field or employees:create_office
 * Users with create_field can only edit field employees.
 */
router.put(
  '/:id',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_CREATE_FIELD, PERMISSIONS.EMPLOYEES_CREATE_OFFICE]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid employee ID' });
        return;
      }

      const parsed = updateEmployeeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      // Check if user can edit this employee
      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { department: { select: { name: true } } },
      });
      if (!existing) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }

      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canCreateAll = ownerBypass || userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);
      if (!canCreateAll && existing.department?.name !== 'FIELD') {
        res.status(403).json({ error: 'You can only edit field employees' });
        return;
      }

      const employee = await prisma.employee.update({
        where: { id },
        data: parsed.data,
      });
      res.json({ data: employee });
    } catch (error) {
      const uniqueConstraintMessage = getEmployeeUniqueConstraintMessage(error);
      if (uniqueConstraintMessage) {
        logger.warn({ error }, 'Duplicate employee update request');
        res.status(409).json({ error: uniqueConstraintMessage });
        return;
      }

      logger.error({ error }, 'Failed to update employee');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PATCH /api/employees/:id/administrative-settings
 * Updates employee administrative assignment settings.
 * Permission: employees:create_field, employees:create_office, or payroll:view
 */
router.patch(
  '/:id/administrative-settings',
  requireAuth,
  requireAnyPermission([
    PERMISSIONS.EMPLOYEES_CREATE_FIELD,
    PERMISSIONS.EMPLOYEES_CREATE_OFFICE,
    PERMISSIONS.PAYROLL_VIEW,
  ]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid employee ID' });
        return;
      }

      const parsed = updateEmployeeAdministrativeSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { department: { select: { name: true } } },
      });
      if (!existing) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }

      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canCreateAll = userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);
      const canCreateField = userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_FIELD);
      const hasPayroll = userPerms.has(PERMISSIONS.PAYROLL_VIEW);
      const canEditAllEmployees = ownerBypass || canCreateAll || hasPayroll;

      if (!canEditAllEmployees && (!canCreateField || existing.department?.name !== 'FIELD')) {
        res.status(403).json({ error: 'You can only edit field employees' });
        return;
      }

      const [department, homeBase, payClassification, benefitsPackage] = await Promise.all([
        prisma.department.findUnique({
          where: { id: parsed.data.departmentId },
          select: { id: true, name: true, isActive: true },
        }),
        parsed.data.defaultHomeBaseId
          ? prisma.homeBase.findUnique({
              where: { id: parsed.data.defaultHomeBaseId },
              select: { id: true, isActive: true },
            })
          : Promise.resolve(null),
        parsed.data.defaultPayClassificationId
          ? prisma.payClassification.findUnique({
              where: { id: parsed.data.defaultPayClassificationId },
              select: { id: true, homeBaseId: true, isActive: true },
            })
          : Promise.resolve(null),
        parsed.data.defaultBenefitsId
          ? prisma.benefits.findUnique({
              where: { id: parsed.data.defaultBenefitsId },
              select: { id: true, isActive: true },
            })
          : Promise.resolve(null),
      ]);

      if (!department || !department.isActive) {
        res.status(400).json({ error: 'Department not found or inactive' });
        return;
      }

      if (!canEditAllEmployees && department.name !== 'FIELD') {
        res.status(403).json({ error: 'You can only assign field department' });
        return;
      }

      if (parsed.data.defaultHomeBaseId && (!homeBase || !homeBase.isActive)) {
        res.status(400).json({ error: 'Home base not found or inactive' });
        return;
      }

      if (parsed.data.defaultPayClassificationId && !parsed.data.defaultHomeBaseId) {
        res.status(400).json({ error: 'Home base is required when assigning pay classification' });
        return;
      }

      if (
        parsed.data.defaultPayClassificationId &&
        (!payClassification || !payClassification.isActive)
      ) {
        res.status(400).json({ error: 'Pay classification not found or inactive' });
        return;
      }

      if (
        payClassification &&
        parsed.data.defaultHomeBaseId &&
        payClassification.homeBaseId !== parsed.data.defaultHomeBaseId
      ) {
        res.status(400).json({ error: 'Pay classification must belong to selected home base' });
        return;
      }

      if (parsed.data.defaultBenefitsId && (!benefitsPackage || !benefitsPackage.isActive)) {
        res.status(400).json({ error: 'Benefits package not found or inactive' });
        return;
      }

      const employee = await prisma.employee.update({
        where: { id },
        data: {
          departmentId: parsed.data.departmentId,
          defaultHomeBaseId: parsed.data.defaultHomeBaseId,
          defaultPayClassificationId: parsed.data.defaultPayClassificationId,
          defaultBenefitsId: parsed.data.defaultBenefitsId,
        },
      });

      res.json({ data: employee });
    } catch (error) {
      logger.error({ error }, 'Failed to update employee administrative settings');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PATCH /api/employees/:id/deactivate
 * Deactivates an employee by setting isActive to false.
 * Permission: employees:deactivate_reactivate
 */
router.patch(
  '/:id/deactivate',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_DEACTIVATE_REACTIVATE]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid employee ID' });
        return;
      }

      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { department: { select: { name: true } } },
      });
      if (!existing) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }

      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canAccessAll = ownerBypass || userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);
      if (!canAccessAll && existing.department?.name !== 'FIELD') {
        res.status(403).json({ error: 'You can only deactivate field employees' });
        return;
      }

      if (!existing.isActive) {
        res.status(400).json({ error: 'Employee is already inactive' });
        return;
      }

      await prisma.employee.update({ where: { id }, data: { isActive: false } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to deactivate employee');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PATCH /api/employees/:id/reactivate
 * Reactivates an employee by setting isActive to true.
 * Permission: employees:deactivate_reactivate
 */
router.patch(
  '/:id/reactivate',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_DEACTIVATE_REACTIVATE]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid employee ID' });
        return;
      }

      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { department: { select: { name: true } } },
      });
      if (!existing) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }

      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canAccessAll = ownerBypass || userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);
      if (!canAccessAll && existing.department?.name !== 'FIELD') {
        res.status(403).json({ error: 'You can only reactivate field employees' });
        return;
      }

      if (existing.isActive) {
        res.status(400).json({ error: 'Employee is already active' });
        return;
      }

      await prisma.employee.update({ where: { id }, data: { isActive: true } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to reactivate employee');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * DELETE /api/employees/:id
 * Soft-deletes an employee by setting isActive to false.
 * Permission: employees:deactivate_reactivate
 */
router.delete(
  '/:id',
  requireAuth,
  requireAnyPermission([PERMISSIONS.EMPLOYEES_DEACTIVATE_REACTIVATE]),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid employee ID' });
        return;
      }

      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { department: { select: { name: true } } },
      });
      if (!existing) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }

      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      const canAccessAll = ownerBypass || userPerms.has(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);
      if (!canAccessAll && existing.department?.name !== 'FIELD') {
        res.status(403).json({ error: 'You can only delete field employees' });
        return;
      }

      await prisma.employee.update({ where: { id }, data: { isActive: false } });
      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to delete employee');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/employees/:id/pto-balance
 * Returns remaining PTO hours for the current calendar year.
 */
router.get('/:id/pto-balance', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = parseInt(req.params.id as string);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid employee ID' });
      return;
    }

    // PTO balances visible to: self, workspace owner, full-access, payroll, PTO viewers,
    // and timesheet editors (foremen entering time for crew members who lack user accounts)
    const isSelf = authReq.user?.employeeId === id;
    let canAccessAll = false;
    if (!isSelf) {
      const userPerms = await getEmployeePermissions(authReq.user!.employeeId!);
      const ownerBypass = await isWorkspaceOwner(authReq.user!.employeeId!);
      canAccessAll =
        ownerBypass ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL) ||
        userPerms.has(PERMISSIONS.PAYROLL_VIEW) ||
        userPerms.has(PERMISSIONS.EMPLOYEES_VIEW_PTO) ||
        userPerms.has(PERMISSIONS.TIMESHEETS_ENTER_EDIT);
      if (!canAccessAll) {
        res.status(403).json({ error: 'Insufficient permissions to view PTO balances' });
        return;
      }
    }

    const employee = await prisma.employee.findUnique({
      where: { id },
      include: { department: { select: { name: true } } },
    });
    if (!employee) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    if (!isSelf && !canAccessAll && employee.department?.name !== 'FIELD') {
      res.status(403).json({ error: 'Insufficient permissions to view this employee' });
      return;
    }

    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);
    const endOfYear = new Date(currentYear + 1, 0, 1);

    const usedPto = await prisma.timeEntry.aggregate({
      where: {
        employeeId: id,
        status: 'APPROVED_BY_PAYROLL',
        date: { gte: startOfYear, lt: endOfYear },
      },
      _sum: {
        ptoVacationHours: true,
        ptoHolidayHours: true,
        ptoSickHours: true,
        ptoPersonalHours: true,
      },
    });

    const usedVacationHours = usedPto._sum.ptoVacationHours || 0;
    const usedHolidayHours = usedPto._sum.ptoHolidayHours || 0;
    const usedSickHours = usedPto._sum.ptoSickHours || 0;
    const usedPersonalHours = usedPto._sum.ptoPersonalHours || 0;

    const balance = {
      vacationRemaining: (employee.ptoVacationHours || 0) - usedVacationHours,
      vacationTotal: employee.ptoVacationHours || 0,
      holidayRemaining: (employee.ptoHolidayHours || 0) - usedHolidayHours,
      holidayTotal: employee.ptoHolidayHours || 0,
      sickRemaining: (employee.ptoSickHours || 0) - usedSickHours,
      sickTotal: employee.ptoSickHours || 0,
      personalRemaining: (employee.ptoPersonalHours || 0) - usedPersonalHours,
      personalTotal: employee.ptoPersonalHours || 0,
      vacationDaysRemaining: null,
      vacationDaysTotal: null,
      holidayDaysRemaining: null,
      holidayDaysTotal: null,
      sickDaysRemaining: null,
      sickDaysTotal: null,
      personalDaysRemaining: null,
      personalDaysTotal: null,
    };

    res.json({ data: balance });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch PTO balance');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PATCH /api/employees/:id/supervisor
 * Updates the supervisor for an employee.
 * Permission: projects:create_edit (project managers can set supervisors)
 */
router.patch(
  '/:id/supervisor',
  requireAuth,
  requireAnyPermission([PERMISSIONS.PROJECTS_CREATE_EDIT]),
  async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        res.status(400).json({ error: 'Invalid employee ID' });
        return;
      }

      const parsed = updateEmployeeSupervisorSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const employee = await prisma.employee.findUnique({ where: { id } });
      if (!employee) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }

      if (parsed.data.supervisorId !== null) {
        const supervisor = await prisma.employee.findUnique({
          where: { id: parsed.data.supervisorId },
        });
        if (!supervisor) {
          res.status(400).json({ error: 'Supervisor not found' });
          return;
        }
      }

      const updated = await prisma.employee.update({
        where: { id },
        data: { supervisorId: parsed.data.supervisorId },
      });
      res.json({ data: { id: updated.id, supervisorId: updated.supervisorId } });
    } catch (error) {
      logger.error({ error }, 'Failed to update employee supervisor');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
