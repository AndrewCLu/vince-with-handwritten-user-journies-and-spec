import { describe, it, expect } from 'vitest';
import {
  generatePayrollCsv,
  type PayrollCsvInput,
  type PayrollCsvEntry,
  type PayrollCsvQbMapping,
} from './csv-export.js';

const defaultMappings: PayrollCsvQbMapping[] = [
  { department: 'FIELD', accountType: 'GROSS_PAY', accountNumber: '56100' },
  { department: 'FIELD', accountType: 'BENEFITS', accountNumber: '56200' },
  { department: 'FIELD', accountType: 'PAYROLL_TAX', accountNumber: '56300' },
  { department: 'FIELD', accountType: 'WORKERS_COMP', accountNumber: '56400' },
  { department: 'OFFICE', accountType: 'GROSS_PAY', accountNumber: '66110' },
  { department: 'OFFICE', accountType: 'BENEFITS', accountNumber: '66120' },
  { department: 'OFFICE', accountType: 'PAYROLL_TAX', accountNumber: '66130' },
  { department: 'OFFICE', accountType: 'WORKERS_COMP', accountNumber: '66140' },
  { department: 'ESTIMATING', accountType: 'GROSS_PAY', accountNumber: '66210' },
  { department: 'ESTIMATING', accountType: 'BENEFITS', accountNumber: '66220' },
  { department: 'ESTIMATING', accountType: 'PAYROLL_TAX', accountNumber: '66230' },
  { department: 'ESTIMATING', accountType: 'WORKERS_COMP', accountNumber: '66240' },
];

function makeEntry(overrides: Partial<PayrollCsvEntry> = {}): PayrollCsvEntry {
  return {
    employeeName: 'John Doe',
    employeeDepartment: 'FIELD',
    workersCompRate: 0.05,
    totalLaborCost: 2100,
    totalPtoCost: 0,
    totalBenefitsCost: 500,
    additionalPay: 0,
    payrollTaxAmount: 160.65,
    benefitsAppliedToPto: false,
    hourlyRate: 52.5,
    ptoVacationHours: 0,
    ptoHolidayHours: 0,
    ptoSickHours: 0,
    ptoPersonalHours: 0,
    totalStHours: 40,
    totalOtHours: 0,
    totalDtHours: 0,
    qbAccountNumber: null,
    benefitSnapshots: [{ calculatedAmount: 500 }],
    timeEntries: [
      {
        projectId: 1,
        customerName: 'Acme Inc',
        jobNumber: '1-26001',
        standardTimeHours: 40,
        overtimeHours: 0,
        doubleTimeHours: 0,
      },
    ],
    ...overrides,
  };
}

function parseCsvRows(csv: string): string[][] {
  const lines = csv.split('\n');
  return lines.map((line) => {
    const fields: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      if (inQuotes) {
        if (line[i] === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (line[i] === '"') {
          inQuotes = false;
        } else {
          current += line[i];
        }
      } else if (line[i] === '"') {
        inQuotes = true;
      } else if (line[i] === ',') {
        fields.push(current);
        current = '';
      } else {
        current += line[i];
      }
    }
    fields.push(current);
    return fields;
  });
}

describe('generatePayrollCsv', () => {
  it('generates correct header row', () => {
    const input: PayrollCsvInput = { payrollTaxRate: 0.0765, entries: [], qbMappings: [] };
    const csv = generatePayrollCsv(input);
    expect(csv).toBe('Account,Debit,Credit,Memo,Name,Billable');
  });

  it('generates 4 rows for single employee, single project (gross pay, benefits, tax, workers comp)', () => {
    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [makeEntry()],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));
    // Header + 4 data rows
    expect(rows.length).toBe(5);

    // Gross Pay row
    expect(rows[1][0]).toBe('56100'); // FIELD GROSS_PAY
    expect(rows[1][1]).toBe('2100.00');
    expect(rows[1][3]).toBe('john doe');
    expect(rows[1][4]).toBe('Acme Inc:1-26001');
    expect(rows[1][5]).toBe('N');

    // Benefits row
    expect(rows[2][0]).toBe('56200'); // FIELD BENEFITS
    expect(rows[2][1]).toBe('500.00');

    // Tax row
    expect(rows[3][0]).toBe('56300'); // FIELD PAYROLL_TAX
    expect(rows[3][1]).toBe('160.65');

    // Workers Comp row
    expect(rows[4][0]).toBe('56400'); // FIELD WORKERS_COMP
    expect(rows[4][1]).toBe('105.00'); // 2100 * 0.05
  });

  it('splits proportionally across multiple projects', () => {
    const entry = makeEntry({
      totalLaborCost: 3000,
      totalBenefitsCost: 600,
      payrollTaxAmount: 229.5,
      totalStHours: 40,
      totalOtHours: 0,
      totalDtHours: 0,
      benefitSnapshots: [{ calculatedAmount: 600 }],
      timeEntries: [
        {
          projectId: 1,
          customerName: 'Acme Inc',
          jobNumber: '1-26001',
          standardTimeHours: 30,
          overtimeHours: 0,
          doubleTimeHours: 0,
        },
        {
          projectId: 2,
          customerName: 'Beta Corp',
          jobNumber: '2-26001',
          standardTimeHours: 10,
          overtimeHours: 0,
          doubleTimeHours: 0,
        },
      ],
    });

    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [entry],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));
    // Header + 4 rows per project (8 data rows)
    expect(rows.length).toBe(9);

    // Project 1 (75%): Gross 2250, Benefits 450, Tax 172.13, WC 112.50
    expect(rows[1][1]).toBe('2250.00');
    expect(rows[1][4]).toBe('Acme Inc:1-26001');

    // Project 2 (25%): Gross 750
    expect(rows[5][1]).toBe('750.00');
    expect(rows[5][4]).toBe('Beta Corp:2-26001');
  });

  it('excludes benefits row for PTO when benefitsAppliedToPto is false', () => {
    const entry = makeEntry({
      ptoVacationHours: 8,
      benefitsAppliedToPto: false,
    });

    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [entry],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));

    // Work rows: 4 (gross, benefits, tax, wc)
    // PTO rows: 3 (gross, tax, wc) — NO benefits
    expect(rows.length).toBe(8); // header + 7

    // Find PTO rows (Name = "Vacation")
    const ptoRows = rows.filter((r) => r[4] === 'Vacation');
    expect(ptoRows.length).toBe(3);
    // Verify no benefits account in PTO rows
    const ptoAccounts = ptoRows.map((r) => r[0]);
    expect(ptoAccounts).not.toContain('56200');
  });

  it('includes benefits row for PTO when benefitsAppliedToPto is true', () => {
    const entry = makeEntry({
      ptoVacationHours: 8,
      benefitsAppliedToPto: true,
    });

    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [entry],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));

    // PTO rows: 4 (gross, benefits, tax, wc) when benefits applied
    const ptoRows = rows.filter((r) => r[4] === 'Vacation');
    expect(ptoRows.length).toBe(4);
    // Verify benefits account is present
    const ptoAccounts = ptoRows.map((r) => r[0]);
    expect(ptoAccounts).toContain('56200');
  });

  it('uses correct account numbers for different departments', () => {
    const officeEntry = makeEntry({
      employeeName: 'Office Worker',
      employeeDepartment: 'OFFICE',
      workersCompRate: 0.01,
    });

    const estimatingEntry = makeEntry({
      employeeName: 'Estimator',
      employeeDepartment: 'ESTIMATING',
      workersCompRate: 0.02,
    });

    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [officeEntry, estimatingEntry],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));

    // Office employee gross pay should use 66110
    const officeGross = rows.find((r) => r[3] === 'office worker' && r[0] === '66110');
    expect(officeGross).toBeDefined();

    // Estimating employee gross pay should use 66210
    const estimatingGross = rows.find((r) => r[3] === 'estimator' && r[0] === '66210');
    expect(estimatingGross).toBeDefined();
  });

  it('skips workers comp rows when workersCompRate is 0', () => {
    const entry = makeEntry({ workersCompRate: 0 });

    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [entry],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));

    // Should have 3 rows (gross, benefits, tax) — no workers comp
    expect(rows.length).toBe(4); // header + 3
    const accounts = rows.slice(1).map((r) => r[0]);
    expect(accounts).not.toContain('56400');
  });

  it('rounds amounts to 2 decimal places', () => {
    const entry = makeEntry({
      totalLaborCost: 1000.333,
      totalBenefitsCost: 200.666,
      payrollTaxAmount: 76.525,
      benefitSnapshots: [{ calculatedAmount: 200.666 }],
    });

    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [entry],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));

    // All debit values should have exactly 2 decimal places
    for (const row of rows.slice(1)) {
      const debit = row[1];
      expect(debit).toMatch(/^\d+\.\d{2}$/);
    }

    // Verify rounding
    expect(rows[1][1]).toBe('1000.33'); // gross
    expect(rows[2][1]).toBe('200.67'); // benefits
    expect(rows[3][1]).toBe('76.53'); // tax
  });

  it('uses per-entry qbAccountNumber override for gross pay instead of department mapping', () => {
    const entry = makeEntry({ qbAccountNumber: '99999' });

    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [entry],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));

    // Gross Pay row should use override account 99999, not department's 56100
    expect(rows[1][0]).toBe('99999');
    // Benefits should still use department mapping
    expect(rows[2][0]).toBe('56200');
  });

  it('PTO billable field is blank, work billable field is N', () => {
    const entry = makeEntry({ ptoVacationHours: 8 });

    const input: PayrollCsvInput = {
      payrollTaxRate: 0.0765,
      entries: [entry],
      qbMappings: defaultMappings,
    };
    const rows = parseCsvRows(generatePayrollCsv(input));

    // Work rows have Billable = "N"
    const workRows = rows.filter((r) => r[4] === 'Acme Inc:1-26001');
    for (const row of workRows) {
      expect(row[5]).toBe('N');
    }

    // PTO rows have Billable = ""
    const ptoRows = rows.filter((r) => r[4] === 'Vacation');
    for (const row of ptoRows) {
      expect(row[5]).toBe('');
    }
  });
});
