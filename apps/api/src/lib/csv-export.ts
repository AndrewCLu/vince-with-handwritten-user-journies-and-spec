/**
 * Generates a CSV journal entry file for QuickBooks import.
 *
 * The CSV format matches the QuickBooks journal entry import specification:
 * Account, Debit, Credit, Memo, Name, Billable
 *
 * For each employee, rows are generated for:
 * - Work hours: allocated proportionally across projects based on hours worked
 * - PTO: Vacation, Holiday, Sick, Personal — each with Gross Pay, Tax, Workers Comp
 *   (Benefits only if benefitsAppliedToPto is true)
 *
 * Account numbers come from QbAccountMapping by department + account type.
 * All amounts go in the Debit column. Rows with $0 debit are skipped.
 */

export interface PayrollCsvTimeEntry {
  projectId: number | null;
  customerName: string;
  jobNumber: string;
  standardTimeHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
}

export interface PayrollCsvEntry {
  employeeName: string;
  employeeDepartment: string;
  workersCompRate: number;
  totalLaborCost: number;
  totalPtoCost: number;
  totalBenefitsCost: number;
  additionalPay: number;
  payrollTaxAmount: number;
  benefitsAppliedToPto: boolean;
  hourlyRate: number;
  ptoVacationHours: number;
  ptoHolidayHours: number;
  ptoSickHours: number;
  ptoPersonalHours: number;
  totalStHours: number;
  totalOtHours: number;
  totalDtHours: number;
  qbAccountNumber: string | null;
  benefitSnapshots: Array<{ calculatedAmount: number }>;
  timeEntries: PayrollCsvTimeEntry[];
}

export interface PayrollCsvQbMapping {
  department: string;
  accountType: string;
  accountNumber: string;
}

export interface PayrollCsvInput {
  payrollTaxRate: number;
  entries: PayrollCsvEntry[];
  qbMappings: PayrollCsvQbMapping[];
}

interface CsvRow {
  account: string;
  debit: string;
  credit: string;
  memo: string;
  name: string;
  billable: string;
}

/**
 * Looks up a QB account number by department and account type.
 * Returns empty string if not found.
 */
function getAccountNumber(
  mappings: PayrollCsvQbMapping[],
  department: string,
  accountType: string,
): string {
  const mapping = mappings.find(
    (m) => m.department === department && m.accountType === accountType,
  );
  return mapping?.accountNumber ?? '';
}

/**
 * Rounds a number to 2 decimal places.
 */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Escapes a CSV field value, wrapping in quotes if it contains commas, quotes, or newlines.
 */
function escapeCsvField(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Generates a CSV string for QuickBooks journal entry import from payroll data.
 */
export function generatePayrollCsv(input: PayrollCsvInput): string {
  const { payrollTaxRate, entries, qbMappings } = input;
  const rows: CsvRow[] = [];

  for (const entry of entries) {
    const memo = entry.employeeName.toLowerCase();
    const dept = entry.employeeDepartment;

    // --- Work hours: allocate proportionally across projects ---
    // Group time entries by project and sum hours
    const projectHoursMap = new Map<
      number | string,
      { hours: number; customerName: string; jobNumber: string }
    >();
    for (const te of entry.timeEntries) {
      const key = te.projectId ?? 'PTO';
      const existing = projectHoursMap.get(key);
      const entryHours = te.standardTimeHours + te.overtimeHours + te.doubleTimeHours;
      if (existing) {
        existing.hours += entryHours;
      } else {
        projectHoursMap.set(key, {
          hours: entryHours,
          customerName: te.customerName,
          jobNumber: te.jobNumber,
        });
      }
    }

    // Use per-entry QB account number override for GROSS_PAY if set
    const grossPayAccount =
      entry.qbAccountNumber || getAccountNumber(qbMappings, dept, 'GROSS_PAY');

    const totalWorkHours = entry.totalStHours + entry.totalOtHours + entry.totalDtHours;
    const totalBenefitsCost = entry.benefitSnapshots.reduce(
      (sum, s) => sum + s.calculatedAmount,
      0,
    );

    // For each project, generate proportional rows
    for (const [, projectData] of projectHoursMap) {
      const proportion = totalWorkHours > 0 ? projectData.hours / totalWorkHours : 0;
      const name = `${projectData.customerName}:${projectData.jobNumber}`;

      // Gross Pay
      const grossPay = round2(entry.totalLaborCost * proportion);
      if (grossPay !== 0) {
        rows.push({
          account: grossPayAccount,
          debit: grossPay.toFixed(2),
          credit: '',
          memo,
          name,
          billable: 'N',
        });
      }

      // Additional Pay (allocated proportionally across projects)
      if (entry.additionalPay > 0) {
        const addlPay = round2(entry.additionalPay * proportion);
        if (addlPay !== 0) {
          rows.push({
            account: grossPayAccount,
            debit: addlPay.toFixed(2),
            credit: '',
            memo: `${memo} - additional pay`,
            name,
            billable: 'N',
          });
        }
      }

      // Benefits
      const benefits = round2(totalBenefitsCost * proportion);
      if (benefits !== 0) {
        rows.push({
          account: getAccountNumber(qbMappings, dept, 'BENEFITS'),
          debit: benefits.toFixed(2),
          credit: '',
          memo,
          name,
          billable: 'N',
        });
      }

      // Payroll Tax
      const tax = round2(entry.payrollTaxAmount * proportion);
      if (tax !== 0) {
        rows.push({
          account: getAccountNumber(qbMappings, dept, 'PAYROLL_TAX'),
          debit: tax.toFixed(2),
          credit: '',
          memo,
          name,
          billable: 'N',
        });
      }

      // Workers Comp
      if (entry.workersCompRate > 0) {
        const workersComp = round2(entry.totalLaborCost * proportion * entry.workersCompRate);
        if (workersComp !== 0) {
          rows.push({
            account: getAccountNumber(qbMappings, dept, 'WORKERS_COMP'),
            debit: workersComp.toFixed(2),
            credit: '',
            memo,
            name,
            billable: 'N',
          });
        }
      }
    }

    // --- PTO rows ---
    const ptoTypes: Array<{ hours: number; name: string }> = [
      { hours: entry.ptoVacationHours, name: 'Vacation' },
      { hours: entry.ptoHolidayHours, name: 'Holiday' },
      { hours: entry.ptoSickHours, name: 'Sick' },
      { hours: entry.ptoPersonalHours, name: 'Personal' },
    ];

    for (const pto of ptoTypes) {
      if (pto.hours <= 0) continue;

      const ptoCost = round2(pto.hours * entry.hourlyRate);

      // Gross Pay for PTO
      if (ptoCost !== 0) {
        rows.push({
          account: grossPayAccount,
          debit: ptoCost.toFixed(2),
          credit: '',
          memo,
          name: pto.name,
          billable: '',
        });
      }

      // Additional Pay for PTO (proportional to this PTO type's hours)
      if (entry.additionalPay > 0) {
        const totalAllHours =
          totalWorkHours +
          entry.ptoVacationHours +
          entry.ptoHolidayHours +
          entry.ptoSickHours +
          entry.ptoPersonalHours;
        if (totalAllHours > 0) {
          const ptoAddlPay = round2(entry.additionalPay * (pto.hours / totalAllHours));
          if (ptoAddlPay !== 0) {
            rows.push({
              account: grossPayAccount,
              debit: ptoAddlPay.toFixed(2),
              credit: '',
              memo: `${memo} - additional pay`,
              name: pto.name,
              billable: '',
            });
          }
        }
      }

      // Benefits for PTO (only if benefitsAppliedToPto is true)
      if (entry.benefitsAppliedToPto && totalBenefitsCost > 0 && totalWorkHours > 0) {
        // Calculate benefits proportional to PTO hours vs total hours that benefits were applied to
        const totalPtoHours =
          entry.ptoVacationHours +
          entry.ptoHolidayHours +
          entry.ptoSickHours +
          entry.ptoPersonalHours;
        const totalHoursForBenefits = totalWorkHours + totalPtoHours;
        const ptoBenefitsProportion = pto.hours / totalHoursForBenefits;
        const ptoBenefits = round2(totalBenefitsCost * ptoBenefitsProportion);
        if (ptoBenefits !== 0) {
          rows.push({
            account: getAccountNumber(qbMappings, dept, 'BENEFITS'),
            debit: ptoBenefits.toFixed(2),
            credit: '',
            memo,
            name: pto.name,
            billable: '',
          });
        }
      }

      // Payroll Tax for PTO
      const ptoTax = round2(ptoCost * payrollTaxRate);
      if (ptoTax !== 0) {
        rows.push({
          account: getAccountNumber(qbMappings, dept, 'PAYROLL_TAX'),
          debit: ptoTax.toFixed(2),
          credit: '',
          memo,
          name: pto.name,
          billable: '',
        });
      }

      // Workers Comp for PTO
      if (entry.workersCompRate > 0) {
        const ptoWorkersComp = round2(ptoCost * entry.workersCompRate);
        if (ptoWorkersComp !== 0) {
          rows.push({
            account: getAccountNumber(qbMappings, dept, 'WORKERS_COMP'),
            debit: ptoWorkersComp.toFixed(2),
            credit: '',
            memo,
            name: pto.name,
            billable: '',
          });
        }
      }
    }
  }

  // Build CSV string
  const header = 'Account,Debit,Credit,Memo,Name,Billable';
  const dataRows = rows.map(
    (r) =>
      `${escapeCsvField(r.account)},${r.debit},${r.credit},${escapeCsvField(r.memo)},${escapeCsvField(r.name)},${r.billable}`,
  );

  return [header, ...dataRows].join('\n');
}
