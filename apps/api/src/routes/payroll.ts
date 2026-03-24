import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requirePermissions } from '../middleware/permissions.js';
import {
  runPayrollSchema,
  bulkExportPayrollSchema,
  updatePayrollTaxRateSchema,
  PERMISSIONS,
  type PayrollRunResponse,
  type PayrollRunListItem,
  type PayrollEntryResponse,
  getFullName,
} from '@spectra/shared';
import { generatePayrollCsv, type PayrollCsvInput } from '../lib/csv-export.js';
import { resolveAutoPayrollWeekEndingDate } from '../lib/payroll-week.js';
import { calculateBenefitLineItemAmount } from '../lib/payroll-helpers.js';

const router = Router();
const PAYROLL_PIPELINE_STATUSES = [
  'SENT_TO_PAYROLL' as const,
  'UNDER_REVIEW_BY_PAYROLL' as const,
  'APPROVED_BY_PAYROLL' as const,
];

/**
 * Maps a payroll entry to the API response format.
 */
function mapPayrollEntry(entry: any): PayrollEntryResponse {
  return {
    id: entry.id,
    payrollRunId: entry.payrollRunId,
    employeeId: entry.employeeId,
    employeeName: entry.employee ? getFullName(entry.employee) : '',
    employeeFirstName: entry.employee?.name ?? '',
    employeeLastName: entry.employee?.lastName ?? '',
    employeeNumber: entry.employee?.employeeNumber ?? '',
    homeBaseTitle: entry.homeBaseTitle,
    payClassificationTitle: entry.payClassificationTitle,
    hourlyRate: entry.hourlyRate,
    totalStHours: entry.totalStHours,
    totalOtHours: entry.totalOtHours,
    totalDtHours: entry.totalDtHours,
    ptoVacationHours: entry.ptoVacationHours,
    ptoHolidayHours: entry.ptoHolidayHours,
    ptoSickHours: entry.ptoSickHours,
    ptoPersonalHours: entry.ptoPersonalHours,
    totalLaborCost: entry.totalLaborCost,
    totalPtoCost: entry.totalPtoCost,
    totalBenefitsCost: entry.totalBenefitsCost,
    totalDeductionsCost: entry.totalDeductionsCost,
    additionalPay: entry.additionalPay,
    payrollTaxAmount: entry.payrollTaxAmount,
    benefitsAppliedToPto: entry.benefitsAppliedToPto,
    qbAccountNumber: entry.qbAccountNumber ?? null,
    benefitSnapshots: entry.benefitSnapshots.map((s: any) => ({
      id: s.id,
      payrollEntryId: s.payrollEntryId,
      benefitLineItemId: s.benefitLineItemId,
      title: s.title,
      isDeduction: s.isDeduction,
      isHourly: s.isHourly,
      rate: s.rate,
      totalHoursApplied: s.totalHoursApplied,
      calculatedAmount: s.calculatedAmount,
      createdAt: s.createdAt.toISOString(),
    })),
    createdAt: entry.createdAt.toISOString(),
  };
}

/**
 * POST /api/payroll/run
 * Runs payroll for a given week ending date.
 * Permission: payroll:process
 */
router.post(
  '/run',
  requireAuth,
  requirePermissions([PERMISSIONS.PAYROLL_PROCESS]),
  async (req, res) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const parsed = runPayrollSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      let weekEndingDate: Date;

      if (parsed.data.weekEndingDate) {
        weekEndingDate = new Date(parsed.data.weekEndingDate + 'T00:00:00.000Z');

        // Validate that weekEndingDate is a Sunday (use UTC to avoid timezone issues)
        if (weekEndingDate.getUTCDay() !== 0) {
          res.status(400).json({ error: 'Week ending date must be a Sunday' });
          return;
        }
      } else {
        // Auto-detect: run next sequential payroll week, or the oldest pending payroll week.
        const lastRun = await prisma.payrollRun.findFirst({
          orderBy: { weekEndingDate: 'desc' },
          select: { weekEndingDate: true },
        });
        const oldestPipelineEntry = await prisma.timeEntry.findFirst({
          where: {
            payrollRunId: null,
            status: { in: PAYROLL_PIPELINE_STATUSES },
          },
          orderBy: { date: 'asc' },
          select: { date: true },
        });

        weekEndingDate = resolveAutoPayrollWeekEndingDate({
          lastRunWeekEndingDate: lastRun?.weekEndingDate ?? null,
          oldestPipelineEntryDate: oldestPipelineEntry?.date ?? null,
        });
      }

      // Check if payroll already exists for this week
      const existingRun = await prisma.payrollRun.findUnique({
        where: { weekEndingDate },
      });
      if (existingRun) {
        res.status(400).json({ error: 'Payroll has already been run for this week' });
        return;
      }

      // Get the Monday of the week (6 days before Sunday)
      const weekStartDate = new Date(weekEndingDate);
      weekStartDate.setUTCDate(weekStartDate.getUTCDate() - 6);
      weekStartDate.setUTCHours(0, 0, 0, 0);

      const weekEndInclusive = new Date(weekEndingDate);
      weekEndInclusive.setUTCHours(23, 59, 59, 999);

      // Fetch time entries that have reached the payroll stage for this week.
      // Entries still in supervisor workflow (PENDING, SENT_TO_SUPERVISOR, etc.)
      // are not yet part of payroll and don't block the run.
      const timeEntries = await prisma.timeEntry.findMany({
        where: {
          date: { gte: weekStartDate, lte: weekEndInclusive },
          payrollRunId: null,
          status: { in: PAYROLL_PIPELINE_STATUSES },
        },
        include: {
          employee: {
            include: {
              defaultHomeBase: true,
              defaultPayClassification: true,
              defaultBenefits: { include: { lineItems: true } },
              department: true,
            },
          },
          homeBase: true,
          payClassification: true,
          benefits: { include: { lineItems: true } },
        },
      });

      if (timeEntries.length === 0) {
        res.status(400).json({ error: 'No time entries in the payroll pipeline for this week' });
        return;
      }

      // When excludeUnapprovedEmployees is true, filter out unapproved entries
      // instead of rejecting the entire run
      let approvedEntries = timeEntries;
      if (parsed.data.excludeUnapprovedEmployees) {
        // Find employees whose entries are all approved
        const employeeEntryMap = new Map<number, typeof timeEntries>();
        for (const entry of timeEntries) {
          const existing = employeeEntryMap.get(entry.employeeId) ?? [];
          existing.push(entry);
          employeeEntryMap.set(entry.employeeId, existing);
        }
        const approvedEmployeeIds = new Set<number>();
        for (const [empId, entries] of employeeEntryMap) {
          if (entries.every((e) => e.status === 'APPROVED_BY_PAYROLL')) {
            approvedEmployeeIds.add(empId);
          }
        }
        approvedEntries = timeEntries.filter((e) => approvedEmployeeIds.has(e.employeeId));

        if (approvedEntries.length === 0) {
          res
            .status(400)
            .json({ error: 'No fully approved employees to include in this payroll run' });
          return;
        }
      } else {
        // All entries that reached payroll must be fully approved
        const unapproved = timeEntries.filter((e) => e.status !== 'APPROVED_BY_PAYROLL');
        if (unapproved.length > 0) {
          res.status(400).json({
            error: 'Not all time entries are approved by payroll',
            details: unapproved.map((e) => ({
              id: e.id,
              employeeId: e.employeeId,
              status: e.status,
            })),
          });
          return;
        }
      }

      // Group entries by employee
      const entriesByEmployee = new Map<number, typeof timeEntries>();
      for (const entry of approvedEntries) {
        const existing = entriesByEmployee.get(entry.employeeId) ?? [];
        existing.push(entry);
        entriesByEmployee.set(entry.employeeId, existing);
      }

      // Load all QB account mappings for snapshotting
      const qbMappings = await prisma.qbAccountMapping.findMany({
        include: { department: true },
      });

      // Run everything in a transaction
      const payrollRun = await prisma.$transaction(async (tx) => {
        const payrollTaxRate = parsed.data.payrollTaxRate ?? 0.0765;

        const run = await tx.payrollRun.create({
          data: {
            weekEndingDate,
            runByUserId: authReq.user.id,
            isLocked: true,
            payrollTaxRate,
          },
        });

        const payrollEntries: any[] = [];

        for (const [employeeId, entries] of entriesByEmployee) {
          const employee = entries[0].employee;
          const benefitsAppliedToPto = employee.benefitsAppliedToPto ?? false;

          const homeBaseTitles = new Set<string>();
          const payClassificationTitles = new Set<string>();
          const hourlyRates = new Set<number>();

          // Aggregate hours
          let totalStHours = 0;
          let totalOtHours = 0;
          let totalDtHours = 0;
          let ptoVacationHours = 0;
          let ptoHolidayHours = 0;
          let ptoSickHours = 0;
          let ptoPersonalHours = 0;
          let totalLaborCost = 0;
          let totalPtoCost = 0;
          let totalBenefitsCost = 0;
          let totalDeductionsCost = 0;
          let additionalPay = 0;

          const benefitSnapshotsById = new Map<
            string,
            {
              benefitLineItemId: string | null;
              title: string;
              isDeduction: boolean;
              isHourly: boolean;
              rate: number;
              totalHoursApplied: number;
              calculatedAmount: number;
            }
          >();

          for (const entry of entries) {
            const entryHomeBase = entry.homeBase ?? employee.defaultHomeBase;
            const entryPayClassification =
              entry.payClassification ?? employee.defaultPayClassification;
            const entryBenefits = entry.benefits ?? employee.defaultBenefits;
            const hourlyRate = entryPayClassification?.hourlyRate ?? 0;

            homeBaseTitles.add(entryHomeBase?.title ?? 'Unknown');
            payClassificationTitles.add(entryPayClassification?.title ?? 'Unknown');
            hourlyRates.add(hourlyRate);

            totalStHours += entry.standardTimeHours;
            totalOtHours += entry.overtimeHours;
            totalDtHours += entry.doubleTimeHours;
            ptoVacationHours += entry.ptoVacationHours;
            ptoHolidayHours += entry.ptoHolidayHours;
            ptoSickHours += entry.ptoSickHours;
            ptoPersonalHours += entry.ptoPersonalHours;

            // Calculate labor/PTO using the row's effective pay classification.
            totalLaborCost +=
              entry.standardTimeHours * hourlyRate +
              entry.overtimeHours * hourlyRate * 1.5 +
              entry.doubleTimeHours * hourlyRate * 2;

            const entryPtoHours =
              entry.ptoVacationHours +
              entry.ptoHolidayHours +
              entry.ptoSickHours +
              entry.ptoPersonalHours;
            totalPtoCost += entryPtoHours * hourlyRate;

            // Additional hourly pay: flat rate applied to all hours including PTO
            const addlRate = entry.additionalHourlyRate ?? 0;
            if (addlRate > 0) {
              const totalEntryHours =
                entry.standardTimeHours +
                entry.overtimeHours +
                entry.doubleTimeHours +
                entryPtoHours;
              additionalPay += addlRate * totalEntryHours;
            }

            if (entryBenefits?.lineItems) {
              for (const lineItem of entryBenefits.lineItems) {
                const rate = lineItem.isHourly
                  ? (lineItem.hourlyRate ?? 0)
                  : (lineItem.percentage ?? 0);

                const benefitResult = calculateBenefitLineItemAmount({
                  isHourly: lineItem.isHourly,
                  rate,
                  hourlyRate,
                  stHours: entry.standardTimeHours,
                  otHours: entry.overtimeHours,
                  dtHours: entry.doubleTimeHours,
                  ptoHours: entryPtoHours,
                  benefitsAppliedToPto,
                });

                if (lineItem.isDeduction) {
                  totalDeductionsCost += benefitResult.calculatedAmount;
                } else {
                  totalBenefitsCost += benefitResult.calculatedAmount;
                }

                const snapshotKey = lineItem.id;
                const existingSnapshot = benefitSnapshotsById.get(snapshotKey);
                if (existingSnapshot) {
                  existingSnapshot.totalHoursApplied += benefitResult.totalHoursApplied;
                  existingSnapshot.calculatedAmount += benefitResult.calculatedAmount;
                } else {
                  benefitSnapshotsById.set(snapshotKey, {
                    benefitLineItemId: lineItem.id,
                    title: lineItem.title,
                    isDeduction: lineItem.isDeduction,
                    isHourly: lineItem.isHourly,
                    rate,
                    totalHoursApplied: benefitResult.totalHoursApplied,
                    calculatedAmount: benefitResult.calculatedAmount,
                  });
                }
              }
            }
          }

          const hasMixedHomeBases = homeBaseTitles.size > 1;
          const hasMixedPayClassifications = payClassificationTitles.size > 1;
          const hasMixedRates = hourlyRates.size > 1;

          if (hasMixedHomeBases || hasMixedPayClassifications || hasMixedRates) {
            logger.warn(
              {
                employeeId,
                homeBaseTitles: [...homeBaseTitles],
                payClassificationTitles: [...payClassificationTitles],
                hourlyRates: [...hourlyRates],
              },
              'Payroll run includes mixed row-level overrides for an employee; using mixed labels',
            );
          }

          const homeBaseTitle =
            homeBaseTitles.size === 1 ? [...homeBaseTitles][0] : 'Mixed (multiple)';
          const payClassificationTitle =
            payClassificationTitles.size === 1
              ? [...payClassificationTitles][0]
              : 'Mixed (multiple)';
          const hourlyRate = [...hourlyRates][0] ?? 0;

          const benefitSnapshots = [...benefitSnapshotsById.values()];
          for (const snapshot of benefitSnapshots) {
            // Normalize to avoid tiny floating precision artifacts in snapshots.
            snapshot.totalHoursApplied = Number(snapshot.totalHoursApplied.toFixed(4));
            snapshot.calculatedAmount = Number(snapshot.calculatedAmount.toFixed(4));
          }

          // Calculate payroll tax (includes additional pay)
          const payrollTaxAmount = (totalLaborCost + additionalPay) * payrollTaxRate;

          // Snapshot QB account number from department mapping
          const deptId = employee.departmentId;
          const qbMapping = deptId
            ? qbMappings.find((m) => m.departmentId === deptId && m.accountType === 'GROSS_PAY')
            : null;
          const qbAccountNumber = qbMapping?.accountNumber ?? null;

          const payrollEntry = await tx.payrollEntry.create({
            data: {
              payrollRunId: run.id,
              employeeId,
              homeBaseTitle,
              payClassificationTitle,
              hourlyRate,
              qbAccountNumber,
              totalStHours,
              totalOtHours,
              totalDtHours,
              ptoVacationHours,
              ptoHolidayHours,
              ptoSickHours,
              ptoPersonalHours,
              totalLaborCost,
              totalPtoCost,
              totalBenefitsCost,
              totalDeductionsCost,
              additionalPay,
              payrollTaxAmount,
              benefitsAppliedToPto,
              benefitSnapshots: {
                create: benefitSnapshots,
              },
            },
            include: {
              employee: { select: { name: true, lastName: true, employeeNumber: true } },
              benefitSnapshots: true,
            },
          });

          payrollEntries.push(payrollEntry);
        }

        // Link all time entries to the payroll run
        await tx.timeEntry.updateMany({
          where: { id: { in: timeEntries.map((e) => e.id) } },
          data: { payrollRunId: run.id },
        });

        return {
          ...run,
          entries: payrollEntries,
        };
      });

      // Calculate summary totals
      const totalLaborCost = payrollRun.entries.reduce(
        (sum: number, e: any) => sum + e.totalLaborCost,
        0,
      );
      const totalPtoCost = payrollRun.entries.reduce(
        (sum: number, e: any) => sum + e.totalPtoCost,
        0,
      );
      const totalBenefitsCost = payrollRun.entries.reduce(
        (sum: number, e: any) => sum + e.totalBenefitsCost,
        0,
      );
      const totalDeductionsCost = payrollRun.entries.reduce(
        (sum: number, e: any) => sum + e.totalDeductionsCost,
        0,
      );
      const totalPayrollTax = payrollRun.entries.reduce(
        (sum: number, e: any) => sum + e.payrollTaxAmount,
        0,
      );
      const totalAdditionalPay = payrollRun.entries.reduce(
        (sum: number, e: any) => sum + e.additionalPay,
        0,
      );

      const data: PayrollRunResponse = {
        id: payrollRun.id,
        weekEndingDate: payrollRun.weekEndingDate.toISOString(),
        runDate: payrollRun.runDate.toISOString(),
        runByUserId: payrollRun.runByUserId,
        isLocked: payrollRun.isLocked,
        payrollTaxRate: payrollRun.payrollTaxRate,
        entries: payrollRun.entries.map(mapPayrollEntry),
        totalLaborCost,
        totalPtoCost,
        totalBenefitsCost,
        totalDeductionsCost,
        totalAdditionalPay,
        totalPayrollTax,
        createdAt: payrollRun.createdAt.toISOString(),
      };

      res.status(201).json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to run payroll');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/payroll
 * Returns list of payroll runs.
 * Permission: payroll:view
 */
router.get('/', requireAuth, requirePermissions([PERMISSIONS.PAYROLL_VIEW]), async (req, res) => {
  try {
    const runs = await prisma.payrollRun.findMany({
      include: {
        entries: {
          select: {
            totalLaborCost: true,
            totalBenefitsCost: true,
            payrollTaxAmount: true,
          },
        },
      },
      orderBy: { weekEndingDate: 'desc' },
    });

    const data: PayrollRunListItem[] = runs.map((run) => ({
      id: run.id,
      weekEndingDate: run.weekEndingDate.toISOString(),
      runDate: run.runDate.toISOString(),
      isLocked: run.isLocked,
      payrollTaxRate: run.payrollTaxRate,
      totalLaborCost: run.entries.reduce((sum, e) => sum + e.totalLaborCost, 0),
      totalBenefitsCost: run.entries.reduce((sum, e) => sum + e.totalBenefitsCost, 0),
      totalPayrollTax: run.entries.reduce((sum, e) => sum + e.payrollTaxAmount, 0),
      employeeCount: run.entries.length,
    }));

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch payroll runs');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/payroll/my-history
 * Returns the authenticated user's own payroll history.
 * No permission required — employees can always view their own payroll.
 */
router.get('/my-history', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.user?.employeeId) {
      res.status(403).json({ error: 'No employee profile linked to this account' });
      return;
    }

    const entries = await prisma.payrollEntry.findMany({
      where: { employeeId: authReq.user.employeeId },
      include: {
        payrollRun: { select: { weekEndingDate: true, runDate: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const data = entries.map((e) => ({
      id: e.id,
      payrollRunId: e.payrollRunId,
      weekEndingDate: e.payrollRun.weekEndingDate.toISOString(),
      runDate: e.payrollRun.runDate.toISOString(),
      hourlyRate: e.hourlyRate,
      totalStHours: e.totalStHours,
      totalOtHours: e.totalOtHours,
      totalDtHours: e.totalDtHours,
      ptoVacationHours: e.ptoVacationHours,
      ptoHolidayHours: e.ptoHolidayHours,
      ptoSickHours: e.ptoSickHours,
      ptoPersonalHours: e.ptoPersonalHours,
      totalLaborCost: e.totalLaborCost,
      totalPtoCost: e.totalPtoCost,
      totalBenefitsCost: e.totalBenefitsCost,
      totalDeductionsCost: e.totalDeductionsCost,
      additionalPay: e.additionalPay,
      payrollTaxAmount: e.payrollTaxAmount,
    }));

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch payroll history');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/payroll/:id
 * Returns payroll run detail with all entries and snapshots.
 * Permission: payroll:view
 */
router.get(
  '/:id',
  requireAuth,
  requirePermissions([PERMISSIONS.PAYROLL_VIEW]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const run = await prisma.payrollRun.findUnique({
        where: { id },
        include: {
          entries: {
            include: {
              employee: { select: { name: true, lastName: true, employeeNumber: true } },
              benefitSnapshots: true,
            },
          },
        },
      });

      if (!run) {
        res.status(404).json({ error: 'Payroll run not found' });
        return;
      }

      const data: PayrollRunResponse = {
        id: run.id,
        weekEndingDate: run.weekEndingDate.toISOString(),
        runDate: run.runDate.toISOString(),
        runByUserId: run.runByUserId,
        isLocked: run.isLocked,
        payrollTaxRate: run.payrollTaxRate,
        entries: run.entries.map(mapPayrollEntry),
        totalLaborCost: run.entries.reduce((sum, e) => sum + e.totalLaborCost, 0),
        totalPtoCost: run.entries.reduce((sum, e) => sum + e.totalPtoCost, 0),
        totalBenefitsCost: run.entries.reduce((sum, e) => sum + e.totalBenefitsCost, 0),
        totalDeductionsCost: run.entries.reduce((sum, e) => sum + e.totalDeductionsCost, 0),
        totalAdditionalPay: run.entries.reduce((sum, e) => sum + e.additionalPay, 0),
        totalPayrollTax: run.entries.reduce((sum, e) => sum + e.payrollTaxAmount, 0),
        createdAt: run.createdAt.toISOString(),
      };

      res.json({ data });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch payroll run detail');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/payroll/:id/employee/:employeeId
 * Returns a specific employee's payroll entry within a payroll run.
 * Permission: payroll:view
 */
router.get(
  '/:id/employee/:employeeId',
  requireAuth,
  requirePermissions([PERMISSIONS.PAYROLL_VIEW]),
  async (req, res) => {
    try {
      const payrollRunId = req.params.id as string;
      const employeeId = parseInt(req.params.employeeId as string);
      if (isNaN(employeeId)) {
        res.status(400).json({ error: 'Invalid employee ID' });
        return;
      }

      const entry = await prisma.payrollEntry.findFirst({
        where: { payrollRunId, employeeId },
        include: {
          employee: { select: { name: true, lastName: true, employeeNumber: true } },
          benefitSnapshots: true,
        },
      });

      if (!entry) {
        res.status(404).json({ error: 'Payroll entry not found' });
        return;
      }

      // Get the time entries for this employee in this payroll run
      const timeEntries = await prisma.timeEntry.findMany({
        where: { payrollRunId, employeeId },
        include: {
          project: { select: { name: true, jobNumber: true } },
        },
        orderBy: { date: 'asc' },
      });

      const entryData = mapPayrollEntry(entry);

      res.json({
        data: {
          ...entryData,
          timeEntries: timeEntries.map((te) => ({
            id: te.id,
            projectName: te.project?.name ?? 'PTO',
            projectJobNumber: te.project?.jobNumber ?? '',
            date: te.date.toISOString(),
            weekday: te.weekday,
            shift: te.shift,
            standardTimeHours: te.standardTimeHours,
            overtimeHours: te.overtimeHours,
            doubleTimeHours: te.doubleTimeHours,
            ptoVacationHours: te.ptoVacationHours,
            ptoHolidayHours: te.ptoHolidayHours,
            ptoSickHours: te.ptoSickHours,
            ptoPersonalHours: te.ptoPersonalHours,
          })),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Failed to fetch employee payroll entry');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PATCH /api/payroll/:id/payroll-tax-rate
 * Updates the payroll tax rate on a run and recalculates payrollTaxAmount for all entries.
 * Permission: payroll:edit
 */
router.patch(
  '/:id/payroll-tax-rate',
  requireAuth,
  requirePermissions([PERMISSIONS.PAYROLL_EDIT]),
  async (req, res) => {
    try {
      const id = req.params.id as string;
      const parsed = updatePayrollTaxRateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const run = await prisma.payrollRun.findUnique({
        where: { id },
        include: { entries: true },
      });
      if (!run) {
        res.status(404).json({ error: 'Payroll run not found' });
        return;
      }

      const { payrollTaxRate } = parsed.data;

      await prisma.$transaction(async (tx) => {
        await tx.payrollRun.update({
          where: { id },
          data: { payrollTaxRate },
        });

        for (const entry of run.entries) {
          const newTaxAmount = (entry.totalLaborCost + entry.additionalPay) * payrollTaxRate;
          await tx.payrollEntry.update({
            where: { id: entry.id },
            data: { payrollTaxAmount: newTaxAmount },
          });
        }
      });

      res.json({ data: { success: true, payrollTaxRate } });
    } catch (error) {
      logger.error({ error }, 'Failed to update payroll tax rate');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * GET /api/payroll/:id/export-csv
 * Generates and returns a CSV journal entry file for QuickBooks import.
 * Permission: payroll:export_qb
 */
router.get(
  '/:id/export-csv',
  requireAuth,
  requirePermissions([PERMISSIONS.PAYROLL_EXPORT_QB]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const run = await prisma.payrollRun.findUnique({
        where: { id },
        include: {
          entries: {
            include: {
              employee: {
                select: {
                  id: true,
                  name: true,
                  lastName: true,
                  department: { select: { name: true } },
                  workersCompRate: true,
                },
              },
              benefitSnapshots: true,
            },
          },
        },
      });

      if (!run) {
        res.status(404).json({ error: 'Payroll run not found' });
        return;
      }

      // Load time entries for this run with project→customer details
      const timeEntries = await prisma.timeEntry.findMany({
        where: { payrollRunId: id },
        include: {
          project: {
            include: {
              customer: { select: { name: true } },
            },
          },
        },
      });

      // Load all QB account mappings
      const qbMappings = await prisma.qbAccountMapping.findMany({
        include: { department: { select: { name: true } } },
      });

      // Build the input for the CSV generator
      const csvInput: PayrollCsvInput = {
        payrollTaxRate: run.payrollTaxRate,
        entries: run.entries.map((entry) => ({
          employeeName: getFullName(entry.employee),
          employeeDepartment: entry.employee.department?.name ?? '',
          workersCompRate: entry.employee.workersCompRate,
          totalLaborCost: entry.totalLaborCost,
          totalPtoCost: entry.totalPtoCost,
          totalBenefitsCost: entry.totalBenefitsCost,
          additionalPay: entry.additionalPay,
          payrollTaxAmount: entry.payrollTaxAmount,
          benefitsAppliedToPto: entry.benefitsAppliedToPto,
          hourlyRate: entry.hourlyRate,
          ptoVacationHours: entry.ptoVacationHours,
          ptoHolidayHours: entry.ptoHolidayHours,
          ptoSickHours: entry.ptoSickHours,
          ptoPersonalHours: entry.ptoPersonalHours,
          totalStHours: entry.totalStHours,
          totalOtHours: entry.totalOtHours,
          totalDtHours: entry.totalDtHours,
          qbAccountNumber: entry.qbAccountNumber,
          benefitSnapshots: entry.benefitSnapshots
            .filter((s) => !s.isDeduction)
            .map((s) => ({ calculatedAmount: s.calculatedAmount })),
          timeEntries: timeEntries
            .filter((te) => te.employeeId === entry.employeeId)
            .map((te) => ({
              projectId: te.projectId,
              customerName: te.project?.customer?.name ?? 'PTO',
              jobNumber: te.project?.jobNumber ?? '',
              standardTimeHours: te.standardTimeHours,
              overtimeHours: te.overtimeHours,
              doubleTimeHours: te.doubleTimeHours,
            })),
        })),
        qbMappings: qbMappings.map((m) => ({
          department: m.department.name,
          accountType: m.accountType,
          accountNumber: m.accountNumber,
        })),
      };

      const csv = generatePayrollCsv(csvInput);

      const weekEnding = run.weekEndingDate.toISOString().split('T')[0];
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="payroll-${weekEnding}.csv"`);
      res.send(csv);
    } catch (error) {
      logger.error({ error }, 'Failed to export payroll CSV');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/payroll/export-bulk-csv
 * Generates and returns a single CSV file containing journal entries for multiple payroll runs.
 * Each run's data is separated by a blank line and a header indicating the week.
 * Permission: payroll:export_qb
 */
router.post(
  '/export-bulk-csv',
  requireAuth,
  requirePermissions([PERMISSIONS.PAYROLL_EXPORT_QB]),
  async (req, res) => {
    try {
      const parsed = bulkExportPayrollSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const { payrollRunIds } = parsed.data;

      // Load all QB account mappings once
      const qbMappings = await prisma.qbAccountMapping.findMany({
        include: { department: { select: { name: true } } },
      });
      const mappingsInput = qbMappings.map((m) => ({
        department: m.department.name,
        accountType: m.accountType,
        accountNumber: m.accountNumber,
      }));

      const csvParts: string[] = [];

      for (const runId of payrollRunIds) {
        const run = await prisma.payrollRun.findUnique({
          where: { id: runId },
          include: {
            entries: {
              include: {
                employee: {
                  select: {
                    id: true,
                    name: true,
                    department: { select: { name: true } },
                    workersCompRate: true,
                  },
                },
                benefitSnapshots: true,
              },
            },
          },
        });

        if (!run) {
          res.status(404).json({ error: `Payroll run not found: ${runId}` });
          return;
        }

        const timeEntries = await prisma.timeEntry.findMany({
          where: { payrollRunId: runId },
          include: {
            project: {
              include: {
                customer: { select: { name: true } },
              },
            },
          },
        });

        const csvInput: PayrollCsvInput = {
          payrollTaxRate: run.payrollTaxRate,
          entries: run.entries.map((entry) => ({
            employeeName: getFullName(entry.employee),
            employeeDepartment: entry.employee.department?.name ?? '',
            workersCompRate: entry.employee.workersCompRate,
            totalLaborCost: entry.totalLaborCost,
            totalPtoCost: entry.totalPtoCost,
            totalBenefitsCost: entry.totalBenefitsCost,
            additionalPay: entry.additionalPay,
            payrollTaxAmount: entry.payrollTaxAmount,
            benefitsAppliedToPto: entry.benefitsAppliedToPto,
            hourlyRate: entry.hourlyRate,
            ptoVacationHours: entry.ptoVacationHours,
            ptoHolidayHours: entry.ptoHolidayHours,
            ptoSickHours: entry.ptoSickHours,
            ptoPersonalHours: entry.ptoPersonalHours,
            totalStHours: entry.totalStHours,
            totalOtHours: entry.totalOtHours,
            totalDtHours: entry.totalDtHours,
            qbAccountNumber: entry.qbAccountNumber,
            benefitSnapshots: entry.benefitSnapshots
              .filter((s) => !s.isDeduction)
              .map((s) => ({ calculatedAmount: s.calculatedAmount })),
            timeEntries: timeEntries
              .filter((te) => te.employeeId === entry.employeeId)
              .map((te) => ({
                projectId: te.projectId,
                customerName: te.project?.customer?.name ?? 'PTO',
                jobNumber: te.project?.jobNumber ?? '',
                standardTimeHours: te.standardTimeHours,
                overtimeHours: te.overtimeHours,
                doubleTimeHours: te.doubleTimeHours,
              })),
          })),
          qbMappings: mappingsInput,
        };

        const weekEnding = run.weekEndingDate.toISOString().split('T')[0];
        const csv = generatePayrollCsv(csvInput);
        csvParts.push(`# Week Ending: ${weekEnding}\n${csv}`);
      }

      const combinedCsv = csvParts.join('\n\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="payroll-bulk-export.csv"`);
      res.send(combinedCsv);
    } catch (error) {
      logger.error({ error }, 'Failed to export bulk payroll CSV');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * POST /api/payroll/:id/unlock
 * Unlocks a payroll run: clears payrollRunId on time entries, deletes the run.
 * Permission: payroll:process
 */
router.post(
  '/:id/unlock',
  requireAuth,
  requirePermissions([PERMISSIONS.PAYROLL_PROCESS]),
  async (req, res) => {
    try {
      const id = req.params.id as string;

      const run = await prisma.payrollRun.findUnique({ where: { id } });
      if (!run) {
        res.status(404).json({ error: 'Payroll run not found' });
        return;
      }

      await prisma.$transaction(async (tx) => {
        // Revert time entries to APPROVED_BY_PAYROLL and clear payrollRunId
        await tx.timeEntry.updateMany({
          where: { payrollRunId: id },
          data: { payrollRunId: null, status: 'APPROVED_BY_PAYROLL' },
        });

        // Delete payroll run (cascades to entries and snapshots)
        await tx.payrollRun.delete({ where: { id } });
      });

      res.json({ data: { success: true } });
    } catch (error) {
      logger.error({ error }, 'Failed to unlock payroll run');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

/**
 * PATCH /api/payroll/:runId/entries/:entryId
 * Overrides frozen hours/rates on a payroll entry and recalculates derived fields.
 * Permission: payroll:edit
 */
router.patch(
  '/:runId/entries/:entryId',
  requireAuth,
  requirePermissions([PERMISSIONS.PAYROLL_EDIT]),
  async (req, res) => {
    try {
      const runId = req.params.runId as string;
      const entryId = req.params.entryId as string;

      const { updatePayrollEntrySchema } = await import('@spectra/shared');
      const parsed = updatePayrollEntrySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
        return;
      }

      const entry = await prisma.payrollEntry.findFirst({
        where: { id: entryId, payrollRunId: runId },
        include: {
          payrollRun: { select: { payrollTaxRate: true } },
          benefitSnapshots: true,
          employee: { select: { benefitsAppliedToPto: true } },
        },
      });
      if (!entry) {
        res.status(404).json({ error: 'Payroll entry not found' });
        return;
      }

      const updates = parsed.data;
      const hourlyRate = updates.hourlyRate ?? entry.hourlyRate;
      const totalStHours = updates.totalStHours ?? entry.totalStHours;
      const totalOtHours = updates.totalOtHours ?? entry.totalOtHours;
      const totalDtHours = updates.totalDtHours ?? entry.totalDtHours;
      const ptoVacationHours = updates.ptoVacationHours ?? entry.ptoVacationHours;
      const ptoHolidayHours = updates.ptoHolidayHours ?? entry.ptoHolidayHours;
      const ptoSickHours = updates.ptoSickHours ?? entry.ptoSickHours;
      const ptoPersonalHours = updates.ptoPersonalHours ?? entry.ptoPersonalHours;

      // Recalculate derived fields
      const totalLaborCost =
        totalStHours * hourlyRate + totalOtHours * hourlyRate * 1.5 + totalDtHours * hourlyRate * 2;

      const totalPtoHours = ptoVacationHours + ptoHolidayHours + ptoSickHours + ptoPersonalHours;
      const totalPtoCost = totalPtoHours * hourlyRate;

      const benefitsAppliedToPto =
        entry.employee?.benefitsAppliedToPto ?? entry.benefitsAppliedToPto;

      // Recalculate benefit snapshots
      let totalBenefitsCost = 0;
      let totalDeductionsCost = 0;
      for (const snapshot of entry.benefitSnapshots) {
        const benefitResult = calculateBenefitLineItemAmount({
          isHourly: snapshot.isHourly,
          rate: snapshot.rate,
          hourlyRate,
          stHours: totalStHours,
          otHours: totalOtHours,
          dtHours: totalDtHours,
          ptoHours: totalPtoHours,
          benefitsAppliedToPto,
        });

        if (snapshot.isDeduction) {
          totalDeductionsCost += benefitResult.calculatedAmount;
        } else {
          totalBenefitsCost += benefitResult.calculatedAmount;
        }

        await prisma.payrollBenefitSnapshot.update({
          where: { id: snapshot.id },
          data: {
            totalHoursApplied: benefitResult.totalHoursApplied,
            calculatedAmount: benefitResult.calculatedAmount,
          },
        });
      }

      // Recalculate additionalPay using the employee's time entries for this payroll run
      const employeeTimeEntries = await prisma.timeEntry.findMany({
        where: { payrollRunId: runId, employeeId: entry.employeeId },
        select: {
          additionalHourlyRate: true,
          standardTimeHours: true,
          overtimeHours: true,
          doubleTimeHours: true,
          ptoVacationHours: true,
          ptoHolidayHours: true,
          ptoSickHours: true,
          ptoPersonalHours: true,
        },
      });

      // Calculate average additionalHourlyRate weighted by hours
      let totalWeightedRate = 0;
      let totalTimeEntryHours = 0;
      for (const te of employeeTimeEntries) {
        const teHours =
          te.standardTimeHours +
          te.overtimeHours +
          te.doubleTimeHours +
          te.ptoVacationHours +
          te.ptoHolidayHours +
          te.ptoSickHours +
          te.ptoPersonalHours;
        const addlRate = te.additionalHourlyRate ?? 0;
        totalWeightedRate += addlRate * teHours;
        totalTimeEntryHours += teHours;
      }
      const avgAdditionalRate =
        totalTimeEntryHours > 0 ? totalWeightedRate / totalTimeEntryHours : 0;

      const allHours = totalStHours + totalOtHours + totalDtHours + totalPtoHours;
      const additionalPay = Number((avgAdditionalRate * allHours).toFixed(4));

      const payrollTaxAmount = (totalLaborCost + additionalPay) * entry.payrollRun.payrollTaxRate;

      const updateData: Record<string, unknown> = {
        hourlyRate,
        totalStHours,
        totalOtHours,
        totalDtHours,
        ptoVacationHours,
        ptoHolidayHours,
        ptoSickHours,
        ptoPersonalHours,
        totalLaborCost,
        totalPtoCost,
        totalBenefitsCost,
        totalDeductionsCost,
        additionalPay,
        payrollTaxAmount,
      };
      if (updates.qbAccountNumber !== undefined) {
        updateData.qbAccountNumber = updates.qbAccountNumber;
      }

      const updated = await prisma.payrollEntry.update({
        where: { id: entryId },
        data: updateData,
        include: {
          employee: { select: { name: true, lastName: true, employeeNumber: true } },
          benefitSnapshots: true,
        },
      });

      res.json({ data: mapPayrollEntry(updated) });
    } catch (error) {
      logger.error({ error }, 'Failed to update payroll entry');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
