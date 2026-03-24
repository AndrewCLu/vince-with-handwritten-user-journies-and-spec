import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { archiveLinkedAlerts, createAlert } from '../lib/alerts.js';
import { sendEmail } from '../lib/email.js';
import { generateTimesheetPdf, type TimesheetPdfData } from '../lib/timesheet-pdf.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  getEmployeePermissions,
  requireAnyPermission,
  isWorkspaceOwner,
} from '../middleware/permissions.js';
import {
  createTimeSheetSchema,
  updateTimeSheetSchema,
  approveEmployeeSchema,
  submitTimeSheetSchema,
  reopenTimeSheetSchema,
  PERMISSIONS,
  getFullName,
  type TimeSheetEntryResponse,
  type TimeSheetResponse,
  type TimeSheetSummary,
  type PtoExceededDetail,
  type EmployeeSummaryEntry,
  type ShiftType,
} from '@spectra/shared';

const router = Router();

const entryInclude = {
  project: { select: { name: true, jobNumber: true } },
  employee: { select: { name: true, lastName: true } },
} as const;

function mapEntry(entry: any): TimeSheetEntryResponse {
  return {
    id: entry.id,
    timeSheetId: entry.timeSheetId,
    projectId: entry.projectId,
    projectName: entry.project?.name ?? null,
    projectJobNumber: entry.project?.jobNumber ?? null,
    employeeId: entry.employeeId,
    employeeName: getFullName(entry.employee),
    employeeFirstName: entry.employee.name,
    employeeLastName: entry.employee.lastName ?? '',
    shift: entry.shift,
    date: entry.date.toISOString(),
    weekday: entry.weekday,
    standardTimeHours: entry.standardTimeHours,
    overtimeHours: entry.overtimeHours,
    doubleTimeHours: entry.doubleTimeHours,
    ptoVacationHours: entry.ptoVacationHours,
    ptoHolidayHours: entry.ptoHolidayHours,
    ptoSickHours: entry.ptoSickHours,
    ptoPersonalHours: entry.ptoPersonalHours,
    homeBaseId: entry.homeBaseId,
    payClassificationId: entry.payClassificationId,
    benefitsId: entry.benefitsId,
    additionalHourlyRate: entry.additionalHourlyRate,
    createdAt: entry.createdAt.toISOString(),
  };
}

function mapSheet(sheet: any, ptoExceededDetails?: PtoExceededDetail[]): TimeSheetResponse {
  const result: TimeSheetResponse = {
    id: sheet.id,
    timesheetNumber: sheet.timesheetNumber ?? null,
    weekStartDate: sheet.weekStartDate.toISOString(),
    status: sheet.status,
    payrollApprovedEmployeeIds: sheet.payrollApprovedEmployeeIds ?? [],
    kickbackNote: sheet.kickbackNote ?? null,
    submittedAt: sheet.submittedAt ? sheet.submittedAt.toISOString() : null,
    createdByUserId: sheet.createdByUserId,
    entries: sheet.entries.map(mapEntry),
    createdAt: sheet.createdAt.toISOString(),
  };
  if (ptoExceededDetails && ptoExceededDetails.length > 0) {
    result.ptoExceededDetails = ptoExceededDetails;
  }
  return result;
}

/**
 * Strips allocated/used fields from PTO exceeded details for non-privileged viewers.
 * Keeps only the exceeded amount, type, and employee info.
 */
function stripPtoDetails(details: PtoExceededDetail[]): PtoExceededDetail[] {
  return details.map((d) => ({
    employeeId: d.employeeId,
    employeeName: d.employeeName,
    employeeFirstName: d.employeeFirstName,
    employeeLastName: d.employeeLastName,
    ptoType: d.ptoType,
    exceeded: d.exceeded,
  }));
}

function getEntryTotalHours(entry: any): number {
  return (
    (entry.standardTimeHours ?? 0) +
    (entry.overtimeHours ?? 0) +
    (entry.doubleTimeHours ?? 0) +
    (entry.ptoVacationHours ?? 0) +
    (entry.ptoHolidayHours ?? 0) +
    (entry.ptoSickHours ?? 0) +
    (entry.ptoPersonalHours ?? 0)
  );
}

function mapSheetSummary(sheet: any): TimeSheetSummary {
  const entries = sheet.entries ?? [];
  const totalHours = entries.reduce((sum: number, e: any) => sum + getEntryTotalHours(e), 0);

  const employeeNames = [...new Set(entries.map((e: any) => getFullName(e.employee)))] as string[];
  const projectLabels = [
    ...new Set(
      entries
        .filter((e: any) => e.project)
        .map((e: any) => `${e.project.jobNumber} - ${e.project.name}`),
    ),
  ] as string[];

  return {
    id: sheet.id,
    timesheetNumber: sheet.timesheetNumber ?? null,
    weekStartDate: sheet.weekStartDate.toISOString(),
    status: sheet.status,
    kickbackNote: sheet.kickbackNote ?? null,
    submittedAt: sheet.submittedAt ? sheet.submittedAt.toISOString() : null,
    totalHours,
    entryCount: entries.length,
    employees: employeeNames,
    projects: projectLabels,
    createdAt: sheet.createdAt.toISOString(),
  };
}

/**
 * Checks access for a time sheet based on creator, supervisor, or payroll role.
 * A supervisor can access a sheet if they supervise any employee in the entries
 * OR if they supervise the user who created the sheet.
 */
async function canAccessSheet(
  authReq: AuthenticatedRequest,
  sheet: { createdByUserId: string; entries?: Array<{ employeeId: number }> },
): Promise<{ isCreator: boolean; isSupervisor: boolean; isPayroll: boolean }> {
  const isCreator = authReq.user.id === sheet.createdByUserId;

  let isSupervisor = false;
  if (authReq.user.employeeId) {
    // Check if the current user supervises any employee in the entries
    if (sheet.entries?.length) {
      const employeeIds = [...new Set(sheet.entries.map((e) => e.employeeId))];
      const employees = await prisma.employee.findMany({
        where: { id: { in: employeeIds } },
        select: { supervisorId: true },
      });
      isSupervisor = employees.some((e) => e.supervisorId === authReq.user.employeeId);
    }

    // Also check if the current user supervises the creator of the sheet
    if (!isSupervisor) {
      const creator = await prisma.user.findUnique({
        where: { id: sheet.createdByUserId },
        select: { employeeId: true },
      });
      if (creator?.employeeId) {
        const creatorEmployee = await prisma.employee.findUnique({
          where: { id: creator.employeeId },
          select: { supervisorId: true },
        });
        isSupervisor = creatorEmployee?.supervisorId === authReq.user.employeeId;
      }
    }
  }

  let isPayroll = false;
  if (authReq.user.employeeId) {
    const perms = await getEmployeePermissions(authReq.user.employeeId);
    const ownerBypass = await isWorkspaceOwner(authReq.user.employeeId);
    isPayroll = perms.has(PERMISSIONS.PAYROLL_VIEW) || ownerBypass;
  }

  return { isCreator, isSupervisor, isPayroll };
}

/**
 * Computes PTO exceeded details for all employees in a time sheet's entries.
 * Aggregates PTO usage across all non-rejected time entries for the current year,
 * then compares against each employee's PTO allocation.
 */
async function computePtoExceededDetails(
  entries: Array<{
    employeeId: number;
    ptoVacationHours: number;
    ptoHolidayHours: number;
    ptoSickHours: number;
    ptoPersonalHours: number;
  }>,
  excludeTimeSheetId?: string,
): Promise<PtoExceededDetail[]> {
  const employeeIds = [...new Set(entries.map((e) => e.employeeId))];
  if (employeeIds.length === 0) return [];

  const employees = await prisma.employee.findMany({
    where: { id: { in: employeeIds } },
    select: {
      id: true,
      name: true,
      lastName: true,
      ptoVacationHours: true,
      ptoHolidayHours: true,
      ptoSickHours: true,
      ptoPersonalHours: true,
    },
  });
  const employeeMap = new Map(employees.map((e) => [e.id, e]));

  const currentYear = new Date().getFullYear();
  const startOfYear = new Date(currentYear, 0, 1);
  const endOfYear = new Date(currentYear + 1, 0, 1);

  // Sum PTO from the sheet's entries per employee
  const sheetPto = new Map<
    number,
    { vacation: number; holiday: number; sick: number; personal: number }
  >();
  for (const entry of entries) {
    const current = sheetPto.get(entry.employeeId) ?? {
      vacation: 0,
      holiday: 0,
      sick: 0,
      personal: 0,
    };
    current.vacation += entry.ptoVacationHours ?? 0;
    current.holiday += entry.ptoHolidayHours ?? 0;
    current.sick += entry.ptoSickHours ?? 0;
    current.personal += entry.ptoPersonalHours ?? 0;
    sheetPto.set(entry.employeeId, current);
  }

  const details: PtoExceededDetail[] = [];

  for (const empId of employeeIds) {
    const emp = employeeMap.get(empId);
    if (!emp) continue;

    // Get existing PTO usage from other time entries (excluding the current sheet)
    const existingWhere: Record<string, unknown> = {
      employeeId: empId,
      status: {
        in: [
          'PENDING',
          'SENT_TO_SUPERVISOR',
          'UNDER_REVIEW_BY_SUPERVISOR',
          'APPROVED_BY_SUPERVISOR',
          'SENT_TO_PAYROLL',
          'UNDER_REVIEW_BY_PAYROLL',
          'APPROVED_BY_PAYROLL',
        ],
      },
      date: { gte: startOfYear, lt: endOfYear },
    };
    if (excludeTimeSheetId) {
      existingWhere.timeSheetId = { not: excludeTimeSheetId };
    }

    const existingPto = await prisma.timeEntry.aggregate({
      where: existingWhere,
      _sum: {
        ptoVacationHours: true,
        ptoHolidayHours: true,
        ptoSickHours: true,
        ptoPersonalHours: true,
      },
    });

    const empSheetPto = sheetPto.get(empId) ?? {
      vacation: 0,
      holiday: 0,
      sick: 0,
      personal: 0,
    };

    const categories: Array<{
      type: 'vacation' | 'holiday' | 'sick' | 'personal';
      allocated: number;
      existingUsed: number;
      sheetUsed: number;
    }> = [
      {
        type: 'vacation',
        allocated: emp.ptoVacationHours ?? 0,
        existingUsed: existingPto._sum.ptoVacationHours ?? 0,
        sheetUsed: empSheetPto.vacation,
      },
      {
        type: 'holiday',
        allocated: emp.ptoHolidayHours ?? 0,
        existingUsed: existingPto._sum.ptoHolidayHours ?? 0,
        sheetUsed: empSheetPto.holiday,
      },
      {
        type: 'sick',
        allocated: emp.ptoSickHours ?? 0,
        existingUsed: existingPto._sum.ptoSickHours ?? 0,
        sheetUsed: empSheetPto.sick,
      },
      {
        type: 'personal',
        allocated: emp.ptoPersonalHours ?? 0,
        existingUsed: existingPto._sum.ptoPersonalHours ?? 0,
        sheetUsed: empSheetPto.personal,
      },
    ];

    for (const cat of categories) {
      const totalUsed = cat.existingUsed + cat.sheetUsed;
      if (totalUsed > cat.allocated && cat.sheetUsed > 0) {
        details.push({
          employeeId: empId,
          employeeName: getFullName(emp),
          employeeFirstName: emp.name,
          employeeLastName: emp.lastName ?? '',
          ptoType: cat.type,
          allocated: cat.allocated,
          used: totalUsed,
          exceeded: totalUsed - cat.allocated,
        });
      }
    }
  }

  return details;
}

/**
 * GET /api/time-sheets
 * List time sheet summaries for a week.
 * Query: ?weekStart=YYYY-MM-DD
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
    const isPayroll = perms.has(PERMISSIONS.PAYROLL_VIEW) || ownerBypass;

    let whereClause: Record<string, unknown> = {};

    // Filter by week if provided
    const weekStart = req.query.weekStart as string | undefined;
    if (weekStart) {
      const startDate = new Date(weekStart + 'T00:00:00.000Z');
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 7);
      whereClause.weekStartDate = { gte: startDate, lt: endDate };
    }

    if (isPayroll) {
      // Payroll can see all sheets
    } else {
      const subordinates = await prisma.employee.findMany({
        where: { supervisorId: employeeId },
        select: { id: true },
      });
      const subordinateIds = subordinates.map((s) => s.id);

      whereClause.OR = [
        { createdByUserId: authReq.user.id },
        { entries: { some: { employeeId: { in: subordinateIds } } } },
      ];
    }

    const sheets = await prisma.timeSheet.findMany({
      where: whereClause,
      include: {
        entries: {
          include: entryInclude,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ data: sheets.map(mapSheetSummary) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch time sheets');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/time-sheets/pending-approval
 * List time sheets that need the current user's approval.
 */
router.get('/pending-approval', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const employeeId = authReq.user.employeeId;

    if (!employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    const perms = await getEmployeePermissions(employeeId);
    const ownerBypass = await isWorkspaceOwner(employeeId);
    const isPayroll = perms.has(PERMISSIONS.PAYROLL_VIEW) || ownerBypass;

    const subordinates = await prisma.employee.findMany({
      where: { supervisorId: employeeId },
      select: { id: true },
    });
    const subordinateIds = subordinates.map((s) => s.id);
    const isSupervisor = subordinateIds.length > 0;

    const statusFilters: string[] = [];
    const orConditions: Record<string, unknown>[] = [];

    if (isSupervisor) {
      // Show sheets containing entries from direct reports
      orConditions.push({
        status: { in: ['SUBMITTED', 'REJECTED_BY_PAYROLL'] },
        entries: { some: { employeeId: { in: subordinateIds } } },
      });

      // Also show sheets created by direct reports (they may have entered time for themselves)
      const subordinateUserIds = await prisma.user.findMany({
        where: { employeeId: { in: subordinateIds } },
        select: { id: true },
      });
      if (subordinateUserIds.length > 0) {
        orConditions.push({
          status: { in: ['SUBMITTED', 'REJECTED_BY_PAYROLL'] },
          createdByUserId: { in: subordinateUserIds.map((u) => u.id) },
        });
      }
    }

    if (isPayroll) {
      orConditions.push({ status: 'APPROVED_BY_SUPERVISOR' });
      // Payroll can also approve directly from SUBMITTED
      orConditions.push({ status: 'SUBMITTED' });
    }

    if (orConditions.length === 0) {
      res.json({ data: [] });
      return;
    }

    const sheets = await prisma.timeSheet.findMany({
      where: { OR: orConditions },
      include: {
        entries: {
          include: entryInclude,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ data: sheets.map(mapSheetSummary) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch pending approval time sheets');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/time-sheets/employee-summary
 * Aggregates time entries per employee for a given week.
 * Query param: weekStart (YYYY-MM-DD format, required).
 * Returns total ST, OT, DT, PTO hours and shift breakdown per employee.
 * Requires one of: approvals:manage (projects:manager), payroll, or admin permission.
 */
router.get(
  '/employee-summary',
  requireAuth,
  requireAnyPermission([PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES, PERMISSIONS.PAYROLL_VIEW]),
  async (req, res) => {
    try {
      const weekStart = req.query.weekStart as string | undefined;
      if (!weekStart) {
        res.status(400).json({ error: 'weekStart query parameter is required (YYYY-MM-DD)' });
        return;
      }

      const startDate = new Date(weekStart + 'T00:00:00.000Z');
      if (isNaN(startDate.getTime())) {
        res.status(400).json({ error: 'Invalid weekStart date format. Use YYYY-MM-DD.' });
        return;
      }
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 7);

      const entries = await prisma.timeEntry.findMany({
        where: {
          date: { gte: startDate, lt: endDate },
        },
        include: {
          employee: { select: { name: true, lastName: true } },
        },
      });

      // Aggregate per employee
      const employeeMap = new Map<
        number,
        {
          employeeName: string;
          employeeFirstName: string;
          employeeLastName: string;
          totalSt: number;
          totalOt: number;
          totalDt: number;
          totalPto: number;
          shiftMap: Map<string, { stHours: number; otHours: number; dtHours: number }>;
        }
      >();

      for (const entry of entries) {
        let agg = employeeMap.get(entry.employeeId);
        if (!agg) {
          agg = {
            employeeName: getFullName(entry.employee),
            employeeFirstName: entry.employee.name,
            employeeLastName: entry.employee.lastName ?? '',
            totalSt: 0,
            totalOt: 0,
            totalDt: 0,
            totalPto: 0,
            shiftMap: new Map(),
          };
          employeeMap.set(entry.employeeId, agg);
        }

        const st = entry.standardTimeHours ?? 0;
        const ot = entry.overtimeHours ?? 0;
        const dt = entry.doubleTimeHours ?? 0;
        const pto =
          (entry.ptoVacationHours ?? 0) +
          (entry.ptoHolidayHours ?? 0) +
          (entry.ptoSickHours ?? 0) +
          (entry.ptoPersonalHours ?? 0);

        agg.totalSt += st;
        agg.totalOt += ot;
        agg.totalDt += dt;
        agg.totalPto += pto;

        const shift = entry.shift ?? 'FIRST';
        let shiftAgg = agg.shiftMap.get(shift);
        if (!shiftAgg) {
          shiftAgg = { stHours: 0, otHours: 0, dtHours: 0 };
          agg.shiftMap.set(shift, shiftAgg);
        }
        shiftAgg.stHours += st;
        shiftAgg.otHours += ot;
        shiftAgg.dtHours += dt;
      }

      const result: EmployeeSummaryEntry[] = [];
      for (const [employeeId, agg] of employeeMap) {
        const totalHours = agg.totalSt + agg.totalOt + agg.totalDt + agg.totalPto;
        const shiftBreakdown: EmployeeSummaryEntry['shiftBreakdown'] = [];
        for (const [shift, shiftAgg] of agg.shiftMap) {
          shiftBreakdown.push({
            shift: shift as ShiftType,
            stHours: shiftAgg.stHours,
            otHours: shiftAgg.otHours,
            dtHours: shiftAgg.dtHours,
          });
        }
        result.push({
          employeeId,
          employeeName: agg.employeeName,
          employeeFirstName: agg.employeeFirstName,
          employeeLastName: agg.employeeLastName,
          totalStHours: agg.totalSt,
          totalOtHours: agg.totalOt,
          totalDtHours: agg.totalDt,
          totalPtoHours: agg.totalPto,
          totalHours,
          shiftBreakdown,
        });
      }

      // Sort by employee name
      result.sort((a, b) => a.employeeName.localeCompare(b.employeeName));

      res.json({ data: result });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch employee summary');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/time-sheets/:id/pdf
 * Generates a PDF of the time sheet.
 * Registered before GET /:id to avoid route conflict.
 */
router.get('/:id/pdf', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.timeSheet.findUnique({
      where: { id },
      include: {
        entries: {
          include: {
            project: { select: { name: true, jobNumber: true } },
            employee: { select: { name: true, employeeNumber: true } },
          },
          orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
        },
      },
    });

    if (!sheet) {
      res.status(404).json({ error: 'Time sheet not found' });
      return;
    }

    const access = await canAccessSheet(authReq, sheet);
    if (!access.isCreator && !access.isSupervisor && !access.isPayroll) {
      res.status(403).json({ error: 'You do not have permission to download this time sheet' });
      return;
    }

    // Compute week end date (6 days after start)
    const weekStart = new Date(sheet.weekStartDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    // Get the creator name for display
    const creator = await prisma.user.findUnique({
      where: { id: sheet.createdByUserId },
      select: { name: true },
    });

    const pdfData: TimesheetPdfData = {
      weekStartDate: weekStart.toISOString(),
      weekEndDate: weekEnd.toISOString(),
      sheetCreatedBy: creator?.name ?? 'Unknown',
      status: sheet.status,
      entries: sheet.entries.map((entry: any) => ({
        employeeName: entry.employee.name,
        employeeNumber: entry.employee.employeeNumber,
        projectName: entry.project?.name ?? 'No Project',
        projectJobNumber: entry.project?.jobNumber ?? '-',
        date: entry.date.toISOString(),
        weekday: entry.weekday,
        standardTimeHours: entry.standardTimeHours ?? 0,
        overtimeHours: entry.overtimeHours ?? 0,
        doubleTimeHours: entry.doubleTimeHours ?? 0,
        ptoVacationHours: entry.ptoVacationHours ?? 0,
        ptoHolidayHours: entry.ptoHolidayHours ?? 0,
        ptoSickHours: entry.ptoSickHours ?? 0,
        ptoPersonalHours: entry.ptoPersonalHours ?? 0,
      })),
    };

    const pdfBuffer = await generateTimesheetPdf(pdfData);

    const startStr = weekStart.toISOString().split('T')[0];
    const filename = `Timesheet-${startStr}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (error) {
    logger.error({ error }, 'Failed to generate time sheet PDF');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/time-sheets/:id
 * Full sheet with all entries. Includes PTO exceeded details.
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.timeSheet.findUnique({
      where: { id },
      include: {
        entries: {
          include: entryInclude,
          orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
        },
      },
    });

    if (!sheet) {
      res.status(404).json({ error: 'Time sheet not found' });
      return;
    }

    const access = await canAccessSheet(authReq, sheet);
    if (!access.isCreator && !access.isSupervisor && !access.isPayroll) {
      res.status(403).json({ error: 'You do not have permission to view this time sheet' });
      return;
    }

    // Compute PTO exceeded details for the response
    const ptoExceeded = await computePtoExceededDetails(sheet.entries, sheet.id);

    // Strip allocated/used from PTO details for non-payroll viewers
    const finalPtoDetails = access.isPayroll ? ptoExceeded : stripPtoDetails(ptoExceeded);

    res.json({ data: mapSheet(sheet, finalPtoDetails) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch time sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time-sheets
 * Create a new time sheet with entries.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const parsed = createTimeSheetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { weekStartDate, entries } = parsed.data;

    const sheet = await prisma.$transaction(async (tx) => {
      const newSheet = await tx.timeSheet.create({
        data: {
          weekStartDate: new Date(weekStartDate + 'T00:00:00.000Z'),
          status: 'PENDING',
          createdByUserId: authReq.user.id,
        },
      });

      // Look up default homeBase/payClassification for each employee
      const employeeIds = [...new Set(entries.map((e) => e.employeeId))];
      const employees = await tx.employee.findMany({
        where: { id: { in: employeeIds } },
        select: {
          id: true,
          defaultHomeBaseId: true,
          defaultPayClassificationId: true,
          defaultBenefitsId: true,
          additionalHourlyRate: true,
        },
      });
      const employeeDefaults = new Map(employees.map((e) => [e.id, e]));

      await tx.timeEntry.createMany({
        data: entries.map((entry) => {
          const empDefaults = employeeDefaults.get(entry.employeeId);
          return {
            projectId: entry.projectId ?? null,
            employeeId: entry.employeeId,
            date: new Date(entry.date + 'T12:00:00.000Z'),
            weekday: entry.weekday,
            shift: entry.shift ?? 'FIRST',
            standardTimeHours: entry.standardTimeHours ?? 0,
            overtimeHours: entry.overtimeHours ?? 0,
            doubleTimeHours: entry.doubleTimeHours ?? 0,
            ptoVacationHours: entry.ptoVacationHours ?? 0,
            ptoHolidayHours: entry.ptoHolidayHours ?? 0,
            ptoSickHours: entry.ptoSickHours ?? 0,
            ptoPersonalHours: entry.ptoPersonalHours ?? 0,
            homeBaseId: entry.homeBaseId ?? empDefaults?.defaultHomeBaseId ?? null,
            payClassificationId:
              entry.payClassificationId ?? empDefaults?.defaultPayClassificationId ?? null,
            benefitsId: entry.benefitsId ?? empDefaults?.defaultBenefitsId ?? null,
            additionalHourlyRate:
              entry.additionalHourlyRate ?? empDefaults?.additionalHourlyRate ?? null,
            status: 'PENDING',
            timeSheetId: newSheet.id,
            createdByUserId: authReq.user.id,
          };
        }),
      });

      return tx.timeSheet.findUnique({
        where: { id: newSheet.id },
        include: {
          entries: {
            include: entryInclude,
            orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
          },
        },
      });
    });

    res.status(201).json({ data: mapSheet(sheet) });
  } catch (error) {
    logger.error({ error }, 'Failed to create time sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PUT /api/time-sheets/:id
 * Update a time sheet: modify/add/remove entries.
 * PENDING sheets editable by creator; SUBMITTED sheets editable by creator/supervisor/payroll.
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.timeSheet.findUnique({
      where: { id },
      include: { entries: { select: { id: true, employeeId: true } } },
    });

    if (!sheet) {
      res.status(404).json({ error: 'Time sheet not found' });
      return;
    }

    const access = await canAccessSheet(authReq, sheet);

    // Check edit permission based on status
    const canEdit =
      (sheet.status === 'PENDING' && access.isCreator) ||
      (sheet.status === 'KICKED_BACK_TO_AUTHOR' && access.isCreator) ||
      (sheet.status === 'SUBMITTED' &&
        (access.isCreator || access.isSupervisor || access.isPayroll)) ||
      (sheet.status === 'REJECTED_BY_PAYROLL' &&
        (access.isCreator || access.isSupervisor || access.isPayroll)) ||
      access.isPayroll;

    if (!canEdit) {
      res.status(403).json({
        error: 'You do not have permission to edit this time sheet in its current status',
      });
      return;
    }

    const parsed = updateTimeSheetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { entries, deletedEntryIds } = parsed.data;
    const newEntryStatus =
      sheet.status === 'SUBMITTED'
        ? 'SENT_TO_SUPERVISOR'
        : sheet.status === 'APPROVED_BY_SUPERVISOR'
          ? 'APPROVED_BY_SUPERVISOR'
          : sheet.status === 'APPROVED_BY_PAYROLL'
            ? 'APPROVED_BY_PAYROLL'
            : sheet.status === 'REJECTED_BY_PAYROLL'
              ? 'APPROVED_BY_SUPERVISOR'
              : sheet.status === 'KICKED_BACK_TO_AUTHOR'
                ? 'PENDING'
                : 'PENDING';

    const updated = await prisma.$transaction(async (tx) => {
      // Snapshot payroll fields from entries being deleted so we can carry them
      // forward to replacement entries (prevents data loss in delete-all-recreate flow)
      const payrollSnapshot = new Map<
        string,
        {
          homeBaseId: string | null;
          payClassificationId: string | null;
          benefitsId: string | null;
          additionalHourlyRate: number | null;
        }
      >();
      if (deletedEntryIds?.length) {
        const entriesToDelete = await tx.timeEntry.findMany({
          where: { id: { in: deletedEntryIds }, timeSheetId: id },
          select: {
            employeeId: true,
            date: true,
            projectId: true,
            homeBaseId: true,
            payClassificationId: true,
            benefitsId: true,
            additionalHourlyRate: true,
          },
        });
        for (const se of entriesToDelete) {
          const key = `${se.employeeId}-${se.date.toISOString()}-${se.projectId ?? 'null'}`;
          payrollSnapshot.set(key, {
            homeBaseId: se.homeBaseId,
            payClassificationId: se.payClassificationId,
            benefitsId: se.benefitsId,
            additionalHourlyRate: se.additionalHourlyRate,
          });
        }

        await tx.timeEntry.deleteMany({
          where: {
            id: { in: deletedEntryIds },
            timeSheetId: id,
          },
        });
      }

      // Look up employee defaults for homeBase/payClassification/benefits
      // so newly created entries preserve these values (mirrors POST create behavior)
      const employeeIds = [...new Set(entries.map((e) => e.employeeId))];
      const employeesWithDefaults = await tx.employee.findMany({
        where: { id: { in: employeeIds } },
        select: {
          id: true,
          defaultHomeBaseId: true,
          defaultPayClassificationId: true,
          defaultBenefitsId: true,
          additionalHourlyRate: true,
        },
      });
      const employeeDefaults = new Map(employeesWithDefaults.map((e) => [e.id, e]));

      // Upsert entries
      for (const entry of entries) {
        if (entry.id) {
          // Update existing — only update payroll fields if explicitly provided
          await tx.timeEntry.update({
            where: { id: entry.id },
            data: {
              projectId: entry.projectId ?? null,
              employeeId: entry.employeeId,
              date: new Date(entry.date + 'T12:00:00.000Z'),
              weekday: entry.weekday,
              shift: entry.shift,
              standardTimeHours: entry.standardTimeHours ?? 0,
              overtimeHours: entry.overtimeHours ?? 0,
              doubleTimeHours: entry.doubleTimeHours ?? 0,
              ptoVacationHours: entry.ptoVacationHours ?? 0,
              ptoHolidayHours: entry.ptoHolidayHours ?? 0,
              ptoSickHours: entry.ptoSickHours ?? 0,
              ptoPersonalHours: entry.ptoPersonalHours ?? 0,
              homeBaseId: entry.homeBaseId,
              payClassificationId: entry.payClassificationId,
              benefitsId: entry.benefitsId,
              additionalHourlyRate: entry.additionalHourlyRate,
            },
          });
        } else {
          // Create new — check snapshot from deleted entries first, then employee defaults
          const entryDate = new Date(entry.date + 'T12:00:00.000Z');
          const snapshotKey = `${entry.employeeId}-${entryDate.toISOString()}-${entry.projectId ?? 'null'}`;
          const snapshot = payrollSnapshot.get(snapshotKey);
          const empDefaults = employeeDefaults.get(entry.employeeId);
          await tx.timeEntry.create({
            data: {
              projectId: entry.projectId ?? null,
              employeeId: entry.employeeId,
              date: entryDate,
              weekday: entry.weekday,
              shift: entry.shift ?? 'FIRST',
              standardTimeHours: entry.standardTimeHours ?? 0,
              overtimeHours: entry.overtimeHours ?? 0,
              doubleTimeHours: entry.doubleTimeHours ?? 0,
              ptoVacationHours: entry.ptoVacationHours ?? 0,
              ptoHolidayHours: entry.ptoHolidayHours ?? 0,
              ptoSickHours: entry.ptoSickHours ?? 0,
              ptoPersonalHours: entry.ptoPersonalHours ?? 0,
              homeBaseId:
                entry.homeBaseId ?? snapshot?.homeBaseId ?? empDefaults?.defaultHomeBaseId ?? null,
              payClassificationId:
                entry.payClassificationId ??
                snapshot?.payClassificationId ??
                empDefaults?.defaultPayClassificationId ??
                null,
              benefitsId:
                entry.benefitsId ?? snapshot?.benefitsId ?? empDefaults?.defaultBenefitsId ?? null,
              additionalHourlyRate:
                entry.additionalHourlyRate ??
                snapshot?.additionalHourlyRate ??
                empDefaults?.additionalHourlyRate ??
                null,
              status: newEntryStatus as any,
              timeSheetId: id,
              createdByUserId: authReq.user.id,
            },
          });
        }
      }

      return tx.timeSheet.findUnique({
        where: { id },
        include: {
          entries: {
            include: entryInclude,
            orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
          },
        },
      });
    });

    res.json({ data: mapSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to update time sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/time-sheets/:id
 * Delete a time sheet and its entries. Only PENDING sheets, creator only.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.timeSheet.findUnique({ where: { id } });
    if (!sheet) {
      res.status(404).json({ error: 'Time sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'Only the creator can delete a time sheet' });
      return;
    }

    if (sheet.status !== 'PENDING' && sheet.status !== 'KICKED_BACK_TO_AUTHOR') {
      res.status(400).json({ error: 'Only pending time sheets can be deleted' });
      return;
    }

    // Entries are cascade-deleted via the relation
    await prisma.timeSheet.delete({ where: { id } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete time sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time-sheets/:id/submit
 * PENDING -> SUBMITTED. Creator only.
 * Checks PTO balances before submitting. If PTO is exceeded, returns a warning
 * with details. Pass `forceSubmit: true` in the request body to submit anyway.
 */
router.post('/:id/submit', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const parsed = submitTimeSheetSchema.safeParse(req.body ?? {});
    const forceSubmit = parsed.success ? (parsed.data.forceSubmit ?? false) : false;

    const sheet = await prisma.timeSheet.findUnique({
      where: { id },
      include: {
        entries: {
          include: entryInclude,
          orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
        },
      },
    });
    if (!sheet) {
      res.status(404).json({ error: 'Time sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'Only the creator can submit this time sheet' });
      return;
    }

    if (
      sheet.status !== 'PENDING' &&
      sheet.status !== 'KICKED_BACK_TO_AUTHOR' &&
      sheet.status !== 'REJECTED_BY_PAYROLL'
    ) {
      res.status(400).json({ error: 'Time sheet cannot be submitted in its current status' });
      return;
    }

    // Check PTO balances unless force-submitting
    if (!forceSubmit) {
      const ptoExceeded = await computePtoExceededDetails(sheet.entries, sheet.id);
      if (ptoExceeded.length > 0) {
        res.json({ warning: 'ptoExceeded', details: ptoExceeded });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Also update individual entry statuses for backward compatibility
      await tx.timeEntry.updateMany({
        where: { timeSheetId: id },
        data: { status: 'SENT_TO_SUPERVISOR' },
      });

      return tx.timeSheet.update({
        where: { id },
        data: {
          status: 'SUBMITTED',
          kickbackNote: null,
          payrollApprovedEmployeeIds: [],
          submittedAt: new Date(),
        },
        include: {
          entries: {
            include: entryInclude,
            orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
          },
        },
      });
    });

    // Auto-dismiss any TIMESHEET_REJECTED alerts for this sheet
    archiveLinkedAlerts(id).catch((err) => {
      logger.error(
        { error: err, timeSheetId: id },
        'Failed to archive rejection alerts on resubmit',
      );
    });

    res.json({ data: mapSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to submit time sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time-sheets/:id/approve
 * Supervisor: SUBMITTED -> APPROVED_BY_SUPERVISOR
 * Payroll: any non-final -> APPROVED_BY_PAYROLL
 */
router.post('/:id/approve', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.timeSheet.findUnique({
      where: { id },
      include: { entries: { select: { id: true, employeeId: true } } },
    });
    if (!sheet) {
      res.status(404).json({ error: 'Time sheet not found' });
      return;
    }

    const access = await canAccessSheet(authReq, sheet);

    let newStatus: string;
    let newEntryStatus: string;

    if (access.isPayroll) {
      if (sheet.status === 'APPROVED_BY_PAYROLL') {
        res.status(400).json({ error: 'Time sheet is already approved by payroll' });
        return;
      }
      newStatus = 'APPROVED_BY_PAYROLL';
      newEntryStatus = 'APPROVED_BY_PAYROLL';
    } else if (access.isSupervisor) {
      if (sheet.status !== 'SUBMITTED' && sheet.status !== 'REJECTED_BY_PAYROLL') {
        res.status(400).json({
          error:
            'Time sheet must be in SUBMITTED or REJECTED_BY_PAYROLL status for supervisor approval',
        });
        return;
      }
      newStatus = 'APPROVED_BY_SUPERVISOR';
      newEntryStatus = 'APPROVED_BY_SUPERVISOR';
    } else {
      res.status(403).json({ error: 'You do not have permission to approve this time sheet' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.timeEntry.updateMany({
        where: { timeSheetId: id },
        data: { status: newEntryStatus as any },
      });

      return tx.timeSheet.update({
        where: { id },
        data: { status: newStatus as any, kickbackNote: null },
        include: {
          entries: {
            include: entryInclude,
            orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
          },
        },
      });
    });

    // Auto-dismiss any linked alerts for all recipients
    await archiveLinkedAlerts(id);

    res.json({ data: mapSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to approve time sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time-sheets/:id/reopen
 * Revert one step back in the approval workflow.
 */
router.post('/:id/reopen', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const parsed = reopenTimeSheetSchema.safeParse(req.body ?? {});
    const kickbackNote = parsed.success ? (parsed.data.note ?? '') : '';

    const sheet = await prisma.timeSheet.findUnique({
      where: { id },
      include: { entries: { select: { id: true, employeeId: true } } },
    });
    if (!sheet) {
      res.status(404).json({ error: 'Time sheet not found' });
      return;
    }

    const access = await canAccessSheet(authReq, sheet);

    let newStatus: string;
    let newEntryStatus: string;

    switch (sheet.status) {
      case 'SUBMITTED':
        if (!access.isSupervisor && !access.isPayroll) {
          res
            .status(403)
            .json({ error: 'Only a supervisor or payroll can reopen a submitted time sheet' });
          return;
        }
        newStatus = 'KICKED_BACK_TO_AUTHOR';
        newEntryStatus = 'PENDING';
        break;

      case 'APPROVED_BY_SUPERVISOR':
        if (!access.isSupervisor && !access.isPayroll) {
          res
            .status(403)
            .json({ error: 'Only the supervisor or payroll can reopen this time sheet' });
          return;
        }
        newStatus = 'SUBMITTED';
        newEntryStatus = 'SENT_TO_SUPERVISOR';
        break;

      case 'APPROVED_BY_PAYROLL':
        if (!access.isPayroll) {
          res.status(403).json({ error: 'Only payroll can reopen this time sheet' });
          return;
        }
        newStatus = 'REJECTED_BY_PAYROLL';
        newEntryStatus = 'APPROVED_BY_SUPERVISOR';
        break;

      case 'REJECTED_BY_PAYROLL':
        // Supervisor can kick back to author, or payroll can also kick back
        if (!access.isSupervisor && !access.isPayroll) {
          res
            .status(403)
            .json({ error: 'Only a supervisor or payroll can reopen this time sheet' });
          return;
        }
        newStatus = 'KICKED_BACK_TO_AUTHOR';
        newEntryStatus = 'PENDING';
        break;

      default:
        res.status(400).json({ error: 'Time sheet cannot be reopened from its current status' });
        return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.timeEntry.updateMany({
        where: { timeSheetId: id },
        data: { status: newEntryStatus as any },
      });

      return tx.timeSheet.update({
        where: { id },
        data: { status: newStatus as any, kickbackNote, payrollApprovedEmployeeIds: [] },
        include: {
          entries: {
            include: entryInclude,
            orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
          },
        },
      });
    });

    // Create alert (non-blocking)
    const weekStartForAlert = new Date(updated.weekStartDate);
    const weekEndForAlert = new Date(weekStartForAlert);
    weekEndForAlert.setDate(weekEndForAlert.getDate() + 6);
    const weekEndAlertStr = weekEndForAlert.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    // Determine alert recipients based on the new status:
    // - REJECTED_BY_PAYROLL: notify the supervisor (via the creator, who is typically the foreman)
    // - KICKED_BACK_TO_AUTHOR: notify the original author
    const isPayrollRejection = newStatus === 'REJECTED_BY_PAYROLL';
    const alertTitle = isPayrollRejection
      ? `Timesheet rejected by payroll — Week ending ${weekEndAlertStr}`
      : `Timesheet sent back — Week ending ${weekEndAlertStr}`;
    const alertMessage = kickbackNote
      ? isPayrollRejection
        ? `A timesheet was rejected by payroll: "${kickbackNote}"`
        : `Your timesheet was sent back: "${kickbackNote}"`
      : isPayrollRejection
        ? 'A timesheet was rejected by payroll and requires your review.'
        : 'Your timesheet was sent back for corrections.';
    const alertLinkUrl = isPayrollRejection
      ? `/approvals/time-sheet/${updated.id}`
      : `/time?sheet=${updated.id}`;

    // For payroll rejection, we need to find supervisors of the employees in the sheet
    let recipientUserIds: string[] = [updated.createdByUserId];
    if (isPayrollRejection) {
      const employeeIds = [...new Set(updated.entries.map((e: any) => e.employeeId))];
      const employees = await prisma.employee.findMany({
        where: { id: { in: employeeIds } },
        select: { supervisorId: true },
      });
      const supervisorIds = [...new Set(employees.map((e) => e.supervisorId).filter(Boolean))];
      if (supervisorIds.length > 0) {
        const supervisorUsers = await prisma.user.findMany({
          where: { employeeId: { in: supervisorIds as number[] } },
          select: { id: true },
        });
        recipientUserIds = supervisorUsers.map((u) => u.id);
      }
      // Also notify the sheet creator
      if (!recipientUserIds.includes(updated.createdByUserId)) {
        recipientUserIds.push(updated.createdByUserId);
      }
    }

    createAlert({
      type: 'TIMESHEET_REJECTED',
      title: alertTitle,
      message: alertMessage,
      linkUrl: alertLinkUrl,
      linkedApprovalId: updated.id,
      createdByUserId: authReq.user.id,
      recipientUserIds,
    }).catch((err) => {
      logger.error({ error: err, timeSheetId: id }, 'Failed to create timesheet rejection alert');
    });

    // Send rejection email to the timesheet creator (non-blocking)
    if (kickbackNote) {
      const weekStart = new Date(updated.weekStartDate);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      const weekEndStr = weekEnd.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });

      prisma.user
        .findUnique({
          where: { id: updated.createdByUserId },
          select: { email: true, name: true },
        })
        .then((creator) => {
          if (!creator?.email) {
            logger.warn(
              { timeSheetId: id, createdByUserId: updated.createdByUserId },
              'Cannot send rejection email: creator email not found',
            );
            return;
          }

          const webUrl = process.env.WEB_URL || 'http://localhost:3000';
          const loginUrl = `${webUrl}/login`;

          return sendEmail({
            to: creator.email,
            subject: `Timesheet Rejected — Week Ending ${weekEndStr}`,
            html: `
<div style="font-family: Arial, Helvetica, sans-serif; max-width: 600px; margin: 0 auto;">
  <div style="background-color: #1a237e; padding: 20px 24px;">
    <h1 style="color: #ffffff; margin: 0; font-size: 20px;">Spectra Electrical Construction LLC</h1>
  </div>
  <div style="padding: 24px; border: 1px solid #e5e7eb; border-top: none;">
    <p style="font-size: 16px; color: #111827;">Hello${creator.name ? ` ${creator.name}` : ''},</p>
    <p style="font-size: 14px; color: #374151; line-height: 1.6;">
      Your timesheet for the week ending <strong>${weekEndStr}</strong> has been sent back and requires your attention.
    </p>
    <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
      <tr>
        <td style="padding: 8px 12px; background: #f9fafb; border: 1px solid #e5e7eb; font-size: 13px; color: #6b7280; width: 140px;">Week Ending</td>
        <td style="padding: 8px 12px; background: #f9fafb; border: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-weight: 600;">${weekEndStr}</td>
      </tr>
      <tr>
        <td style="padding: 8px 12px; border: 1px solid #e5e7eb; font-size: 13px; color: #6b7280;">Reason</td>
        <td style="padding: 8px 12px; border: 1px solid #e5e7eb; font-size: 13px; color: #111827;">${kickbackNote}</td>
      </tr>
    </table>
    <p style="font-size: 14px; color: #374151; line-height: 1.6;">
      Please log in to review and correct the issues, then resubmit your timesheet.
    </p>
    <div style="text-align: center; margin: 24px 0;">
      <a href="${loginUrl}" style="display: inline-block; background-color: #1a237e; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; font-size: 16px; font-weight: 600;">Log In to Spectra OS</a>
    </div>
    <p style="font-size: 13px; color: #6b7280; line-height: 1.5;">
      If you have questions about why your timesheet was sent back, please contact your supervisor.
    </p>
  </div>
</div>
`,
          });
        })
        .catch((err) => {
          logger.error({ error: err, timeSheetId: id }, 'Failed to send timesheet rejection email');
        });
    }

    res.json({ data: mapSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to reopen time sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/time-sheets/:id/approve-employee
 * Payroll approves a single employee's entries within a timesheet.
 * When all employees are approved, the sheet auto-transitions to APPROVED_BY_PAYROLL.
 */
router.post('/:id/approve-employee', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const parsed = approveEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { employeeId } = parsed.data;

    const sheet = await prisma.timeSheet.findUnique({
      where: { id },
      include: { entries: { select: { id: true, employeeId: true } } },
    });

    if (!sheet) {
      res.status(404).json({ error: 'Time sheet not found' });
      return;
    }

    const access = await canAccessSheet(authReq, sheet);
    if (!access.isPayroll) {
      res.status(403).json({ error: 'Only payroll can approve individual employees' });
      return;
    }

    if (sheet.status !== 'APPROVED_BY_SUPERVISOR' && sheet.status !== 'SUBMITTED') {
      res.status(400).json({
        error: 'Time sheet must be approved by supervisor or submitted for per-employee approval',
      });
      return;
    }

    // Check that the employee has entries in this sheet
    const hasEntries = sheet.entries.some((e) => e.employeeId === employeeId);
    if (!hasEntries) {
      res.status(400).json({ error: 'Employee has no entries in this time sheet' });
      return;
    }

    // Add employee to approved list
    const currentApproved = new Set(sheet.payrollApprovedEmployeeIds);
    currentApproved.add(employeeId);
    const updatedApprovedIds = Array.from(currentApproved);

    // Check if all employees in the sheet are now approved
    const allEmployeeIds = [...new Set(sheet.entries.map((e) => e.employeeId))];
    const allApproved = allEmployeeIds.every((eid) => updatedApprovedIds.includes(eid));

    const updated = await prisma.$transaction(async (tx) => {
      // Update the per-employee entry statuses
      await tx.timeEntry.updateMany({
        where: { timeSheetId: id, employeeId },
        data: { status: 'APPROVED_BY_PAYROLL' },
      });

      const updateData: Record<string, unknown> = {
        payrollApprovedEmployeeIds: updatedApprovedIds,
      };

      // If all employees are approved, transition the whole sheet
      if (allApproved) {
        updateData.status = 'APPROVED_BY_PAYROLL';
      }

      return tx.timeSheet.update({
        where: { id },
        data: updateData,
        include: {
          entries: {
            include: entryInclude,
            orderBy: [{ employeeId: 'asc' }, { date: 'asc' }, { projectId: 'asc' }],
          },
        },
      });
    });

    // Auto-dismiss linked alerts for all recipients if fully approved
    if (allApproved) {
      await archiveLinkedAlerts(id);
    }

    res.json({ data: mapSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to approve employee in time sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
