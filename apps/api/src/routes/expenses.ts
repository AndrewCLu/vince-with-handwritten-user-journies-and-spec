import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getEmployeePermissions, isWorkspaceOwner } from '../middleware/permissions.js';
import {
  PERMISSIONS,
  type UnifiedExpenseEntry,
  type ExpenseCategory,
  getFullName,
} from '@spectra/shared';

const router = Router();

const includeRelations = {
  project: { select: { name: true, jobNumber: true } },
  employee: { select: { name: true, lastName: true } },
} as const;

const materialInclude = {
  ...includeRelations,
  expenseCategory: { select: { name: true } },
} as const;

/**
 * GET /api/expenses
 * Aggregation endpoint that queries all 4 expense tables and returns a merged,
 * sorted list of UnifiedExpenseEntry[].
 *
 * Query params: projectId, employeeId, vendor, startDate, endDate, includeDrafts
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user.employeeId;

    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    const isAccountsPayable = perms.has(PERMISSIONS.AP_APPROVE_EXPENSES) || ownerBypass;

    // Build visibility clause (own + subordinate, or all if AP)
    let visibilityClause: Record<string, unknown> = {};
    if (!isAccountsPayable) {
      const subordinates = await prisma.employee.findMany({
        where: { supervisorId: employeeId },
        select: { id: true },
      });
      const subordinateIds = subordinates.map((s) => s.id);
      visibilityClause = {
        OR: [{ createdByUserId: authReq.user.id }, { employeeId: { in: subordinateIds } }],
      };
    }

    // Parse shared filter params
    const projectIdParam = parseInt(req.query.projectId as string);
    const employeeIdParam = parseInt(req.query.employeeId as string);
    const vendorParam = req.query.vendor as string;
    const startDateParam = req.query.startDate as string;
    const endDateParam = req.query.endDate as string;
    const includeDrafts = req.query.includeDrafts === 'true';

    // Date filter object (reused across queries that have a date field)
    let dateFilter: Record<string, Date> | undefined;
    if (startDateParam || endDateParam) {
      dateFilter = {};
      if (startDateParam) dateFilter.gte = new Date(startDateParam);
      if (endDateParam) {
        const end = new Date(endDateParam);
        end.setUTCHours(23, 59, 59, 999);
        dateFilter.lte = end;
      }
    }

    // --- Material entries ---
    const materialWhere: Record<string, unknown> = { ...visibilityClause };
    if (!isNaN(projectIdParam)) materialWhere.projectId = projectIdParam;
    if (!includeDrafts) materialWhere.isDraft = false;
    if (!isNaN(employeeIdParam)) materialWhere.employeeId = employeeIdParam;
    if (vendorParam) materialWhere.vendor = { contains: vendorParam, mode: 'insensitive' };
    if (dateFilter) materialWhere.date = dateFilter;

    // --- Rental entries ---
    const rentalWhere: Record<string, unknown> = { ...visibilityClause };
    if (!isNaN(projectIdParam)) rentalWhere.projectId = projectIdParam;
    if (!isNaN(employeeIdParam)) rentalWhere.employeeId = employeeIdParam;
    if (vendorParam) rentalWhere.vendor = { contains: vendorParam, mode: 'insensitive' };
    if (dateFilter) rentalWhere.date = dateFilter;

    // --- Subcontractor entries ---
    const subWhere: Record<string, unknown> = { ...visibilityClause };
    if (!isNaN(projectIdParam)) subWhere.projectId = projectIdParam;
    if (!isNaN(employeeIdParam)) subWhere.employeeId = employeeIdParam;
    if (vendorParam) subWhere.subcontractorName = { contains: vendorParam, mode: 'insensitive' };
    if (dateFilter) subWhere.date = dateFilter;

    // --- Tools & General entries ---
    const toolsWhere: Record<string, unknown> = { ...visibilityClause };
    if (!isNaN(projectIdParam)) toolsWhere.projectId = projectIdParam;
    if (!isNaN(employeeIdParam)) toolsWhere.employeeId = employeeIdParam;
    if (vendorParam) toolsWhere.vendor = { contains: vendorParam, mode: 'insensitive' };
    if (dateFilter) toolsWhere.date = dateFilter;

    // Execute all 4 queries in parallel
    const [materialEntries, rentalEntries, subcontractorEntries, toolsGeneralEntries] =
      await Promise.all([
        prisma.materialEntry.findMany({
          where: materialWhere,
          include: materialInclude,
          orderBy: { date: 'desc' },
        }),
        prisma.rentalEntry.findMany({
          where: rentalWhere,
          include: includeRelations,
          orderBy: { date: 'desc' },
        }),
        prisma.subcontractorEntry.findMany({
          where: subWhere,
          include: includeRelations,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.toolsGeneralExpenseEntry.findMany({
          where: toolsWhere,
          include: includeRelations,
          orderBy: { date: 'desc' },
        }),
      ]);

    // Map to unified shape
    const unified: UnifiedExpenseEntry[] = [];

    for (const e of materialEntries) {
      const catName =
        (e as unknown as { expenseCategory?: { name: string } }).expenseCategory?.name ??
        'Material';
      unified.push({
        id: e.id,
        category: 'material' as ExpenseCategory,
        projectId: e.projectId ?? null,
        projectName: e.project?.name ?? null,
        projectJobNumber: e.project?.jobNumber ?? null,
        employeeId: e.employeeId ?? null,
        employeeName: e.employee ? getFullName(e.employee) : null,
        employeeFirstName: e.employee?.name ?? null,
        employeeLastName: e.employee?.lastName ?? null,
        vendorOrName: e.vendor,
        date: e.date.toISOString(),
        amount: e.amount,
        poNumber: e.poNumber,
        description: e.description ?? null,
        receiptUrl: e.receiptUrl,
        committedCostEntryId: e.committedCostEntryId ?? null,
        isDraft: e.isDraft,
        isSentToAccountsPayable: e.isSentToAccountsPayable,
        isApprovedByAccountsPayable: e.isApprovedByAccountsPayable,
        createdAt: e.createdAt.toISOString(),
        expenseCategoryId: e.expenseCategoryId ?? null,
        expenseCategoryName: catName,
      });
    }

    for (const e of rentalEntries) {
      unified.push({
        id: e.id,
        category: 'rental' as ExpenseCategory,
        projectId: e.projectId,
        projectName: e.project.name,
        projectJobNumber: e.project.jobNumber,
        employeeId: e.employeeId ?? null,
        employeeName: e.employee ? getFullName(e.employee) : null,
        employeeFirstName: e.employee?.name ?? null,
        employeeLastName: e.employee?.lastName ?? null,
        vendorOrName: e.vendor,
        date: e.date.toISOString(),
        amount: e.amount,
        poNumber: e.poNumber,
        description: e.description ?? null,
        receiptUrl: e.receiptUrl,
        committedCostEntryId: e.committedCostEntryId ?? null,
        isDraft: e.isDraft,
        isSentToAccountsPayable: e.isSentToAccountsPayable,
        isApprovedByAccountsPayable: e.isApprovedByAccountsPayable,
        createdAt: e.createdAt.toISOString(),
        expenseCategoryId: null,
        expenseCategoryName: 'Rental',
      });
    }

    for (const e of subcontractorEntries) {
      unified.push({
        id: e.id,
        category: 'subcontractor' as ExpenseCategory,
        projectId: e.projectId,
        projectName: e.project.name,
        projectJobNumber: e.project.jobNumber,
        employeeId: e.employeeId ?? null,
        employeeName: e.employee ? getFullName(e.employee) : null,
        employeeFirstName: e.employee?.name ?? null,
        employeeLastName: e.employee?.lastName ?? null,
        vendorOrName: e.subcontractorName,
        date: e.date?.toISOString() ?? null,
        amount: e.amount,
        poNumber: e.poNumber,
        description: e.description ?? null,
        receiptUrl: e.receiptUrl,
        committedCostEntryId: e.committedCostEntryId ?? null,
        isDraft: e.isDraft,
        isSentToAccountsPayable: e.isSentToAccountsPayable,
        isApprovedByAccountsPayable: e.isApprovedByAccountsPayable,
        createdAt: e.createdAt.toISOString(),
        expenseCategoryId: null,
        expenseCategoryName: 'Subcontractor',
      });
    }

    for (const e of toolsGeneralEntries) {
      unified.push({
        id: e.id,
        category: 'tools_general' as ExpenseCategory,
        projectId: e.projectId,
        projectName: e.project.name,
        projectJobNumber: e.project.jobNumber,
        employeeId: e.employeeId ?? null,
        employeeName: e.employee ? getFullName(e.employee) : null,
        employeeFirstName: e.employee?.name ?? null,
        employeeLastName: e.employee?.lastName ?? null,
        vendorOrName: e.vendor,
        date: e.date.toISOString(),
        amount: e.amount,
        poNumber: e.poNumber,
        description: e.description ?? null,
        receiptUrl: e.receiptUrl,
        committedCostEntryId: null,
        isDraft: e.isDraft,
        isSentToAccountsPayable: e.isSentToAccountsPayable,
        isApprovedByAccountsPayable: e.isApprovedByAccountsPayable,
        createdAt: e.createdAt.toISOString(),
        expenseCategoryId: null,
        expenseCategoryName: 'Tools & General',
      });
    }

    // Sort by date descending, falling back to createdAt for entries without date
    unified.sort((a, b) => {
      const dateA = a.date ?? a.createdAt;
      const dateB = b.date ?? b.createdAt;
      return new Date(dateB).getTime() - new Date(dateA).getTime();
    });

    res.json({ data: unified });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch unified expenses');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
