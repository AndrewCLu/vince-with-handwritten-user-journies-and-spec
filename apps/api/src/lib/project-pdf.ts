import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';
import { logger } from './logging.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const LOGO_PATH = join(__dirname, '../../assets/spectra-logo.png');

// Colors
const HEADER_BG = '#1a237e';
const HEADER_TEXT = '#FFFFFF';
const LIGHT_ROW_BG = '#f5f5f5';
const BORDER_COLOR = '#cccccc';

export interface ProjectPdfData {
  project: {
    name: string;
    jobNumber: string;
    customerName: string;
    projectManager: string | null;
    estimator: string | null;
    siteAddress: string | null;
    billingAddress: string | null;
    startDate: string | null;
    completionDeadline: string | null;
    dateAwarded: string | null;
    customerPoNumber: string | null;
    estimateNumber: string | null;
    jobStatus: string;
    bidAmount: number | null;
    overhead: string | null;
    markup: string | null;
    // General Contractor fields
    generalContractor: string | null;
    generalContractorJobNumber: string | null;
    generalContractorOfficePhoneNumber: string | null;
    generalContractorProjectManager: string | null;
    generalContractorProjectManagerCellNumber: string | null;
    generalContractorSuperIntendent: string | null;
    generalContractorSuperIntendentCellNumber: string | null;
  };
  laborSummary: {
    totalStHours: number;
    totalOtHours: number;
    totalDtHours: number;
    totalLaborCost: number;
  };
  laborEntries: {
    date: string;
    employeeName: string;
    stHours: number;
    otHours: number;
    dtHours: number;
    shift: string;
  }[];
  materialEntries: {
    date: string;
    employeeName: string | null;
    vendor: string;
    amount: number;
    poNumber: string | null;
    description: string | null;
    isApproved: boolean;
  }[];
  rentalEntries: {
    date: string;
    employeeName: string | null;
    vendor: string;
    amount: number;
    poNumber: string | null;
    description: string | null;
  }[];
  subcontractorEntries: {
    employeeName: string | null;
    subcontractorName: string;
    amount: number;
    poNumber: string | null;
    description: string | null;
  }[];
  toolsGeneralEntries: {
    date: string;
    employeeName: string | null;
    vendor: string;
    amount: number;
    poNumber: string | null;
    description: string | null;
  }[];
  committedCosts: {
    vendorName: string;
    costType: string;
    poNumber: string | null;
    poAmount: number;
    poDate: string | null;
    amountInvoiced: number;
    retainagePercentage: number;
    retainedAmount: number;
    description: string | null;
  }[];
  changeOrders: {
    description: string | null;
    amount: number;
    isApproved: boolean;
    laborHours: number | null;
    laborDollarValue: number | null;
    materialAmount: number | null;
    subcontractorAmount: number | null;
    rentalAmount: number | null;
    toolsGeneralAmount: number | null;
    dateCompleted: string | null;
  }[];
  tmSheetsSummary: {
    tmNumber: number;
    description: string | null;
    employeeCount: number;
    status: string;
    createdAt: string;
  }[];
  dailyLogsSummary: {
    date: string;
    employeeName: string;
    weatherConditions: string | null;
    temperature: string | null;
    projectDelays: string | null;
    notes: string | null;
  }[];
  billingEntries: {
    dateBilled: string;
    amountBilled: number;
    dateReceived: string | null;
    amountReceived: number | null;
    quickbooksInvoiceNumber: string | null;
    notes: string | null;
  }[];
  financialSummary: {
    bidAmount: number | null;
    totalProjectAmount: number;
    changeOrdersApproved: number;
    tmAmount: number;
    totalSpent: number;
    laborTotal: number;
    laborSpent: number;
    laborBaseCost: number;
    laborEmployerBenefits: number;
    laborPayrollTax: number;
    laborWorkersComp: number;
    laborFullyBurdenedCost: number;
    totalMaterial: number;
    materialBudget: number;
    totalRental: number;
    rentalBudget: number;
    totalSubcontractor: number;
    subcontractorBudget: number;
    totalToolsGeneral: number;
    toolsGeneralBudget: number;
    totalChangeOrders: number;
    bidAmountBilled: number;
    bidAmountReceived: number;
    bidAverageHourlyRate: number | null;
    bidTotalHours: number | null;
    currentAverageHourlyRate: number;
    totalHoursWorked: number;
    hoursRemaining: number;
    actualBurdenedHourlyRate: number;
    adjustedHoursRemaining: number;
  };
  includeFinancials: boolean;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  });
}

function formatCurrency(amount: number): string {
  return '$' + amount.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Check if we need a page break, and add one if so. */
function checkPageBreak(doc: PDFKit.PDFDocument, y: number, requiredSpace: number): number {
  const pageHeight = 792; // Letter height
  const bottomMargin = 40;
  if (y + requiredSpace > pageHeight - bottomMargin) {
    doc.addPage();
    return 60;
  }
  return y;
}

/**
 * Draws a table with headers and rows.
 * Returns the Y position after the table.
 */
function drawTable(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  headers: string[],
  rows: string[][],
  colWidths: number[],
): number {
  const rowHeight = 22;
  const headerHeight = 24;
  const fontSize = 9;
  const headerFontSize = 9;
  const padding = 4;
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);
  const pageHeight = 792;
  const bottomMargin = 40;

  // Header row
  doc.save();
  doc.rect(x, y, totalWidth, headerHeight).fill(HEADER_BG);
  doc.font('Helvetica-Bold').fontSize(headerFontSize).fillColor(HEADER_TEXT);
  let colX = x;
  for (let i = 0; i < headers.length; i++) {
    doc.text(headers[i], colX + padding, y + 6, {
      width: colWidths[i] - padding * 2,
      align: 'left',
    });
    colX += colWidths[i];
  }
  doc.restore();
  y += headerHeight;

  // Data rows
  doc.font('Helvetica').fontSize(fontSize).fillColor('#000000');
  for (let r = 0; r < rows.length; r++) {
    // Page break check for data rows
    if (y + rowHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = 60;
      // Redraw header on new page
      doc.save();
      doc.rect(x, y, totalWidth, headerHeight).fill(HEADER_BG);
      doc.font('Helvetica-Bold').fontSize(headerFontSize).fillColor(HEADER_TEXT);
      colX = x;
      for (let i = 0; i < headers.length; i++) {
        doc.text(headers[i], colX + padding, y + 6, {
          width: colWidths[i] - padding * 2,
          align: 'left',
        });
        colX += colWidths[i];
      }
      doc.restore();
      y += headerHeight;
      doc.font('Helvetica').fontSize(fontSize).fillColor('#000000');
    }

    // Alternate row background
    if (r % 2 === 1) {
      doc.save();
      doc.rect(x, y, totalWidth, rowHeight).fill(LIGHT_ROW_BG);
      doc.restore();
      doc.fillColor('#000000');
    }

    colX = x;
    for (let c = 0; c < rows[r].length; c++) {
      doc.text(rows[r][c], colX + padding, y + 6, {
        width: colWidths[c] - padding * 2,
        align: 'left',
      });
      colX += colWidths[c];
    }
    y += rowHeight;
  }

  // Bottom border
  doc.save();
  doc
    .moveTo(x, y)
    .lineTo(x + totalWidth, y)
    .strokeColor(BORDER_COLOR)
    .lineWidth(0.5)
    .stroke();
  doc.restore();

  return y;
}

/** Draws a section heading and returns new Y position. */
function drawSectionHeading(
  doc: PDFKit.PDFDocument,
  y: number,
  title: string,
  leftMargin: number,
): number {
  y = checkPageBreak(doc, y, 60);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(HEADER_BG).text(title, leftMargin, y);
  return y + 16;
}

/** Draws a key-value info field pair. Returns the new Y position. */
function drawInfoFields(
  doc: PDFKit.PDFDocument,
  y: number,
  fields: [string, string][],
  leftMargin: number,
  labelWidth: number,
): number {
  doc.font('Helvetica').fontSize(9).fillColor('#000000');
  for (const [label, value] of fields) {
    y = checkPageBreak(doc, y, 16);
    doc.font('Helvetica-Bold').text(label, leftMargin, y, { continued: false });
    doc.font('Helvetica').text(value, leftMargin + labelWidth, y);
    y += 16;
  }
  return y;
}

/**
 * Generates a comprehensive project PDF report.
 * Financial sections are conditionally included based on the `includeFinancials` flag.
 */
export async function generateProjectPdf(data: ProjectPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'LETTER',
        margins: { top: 40, bottom: 40, left: 40, right: 40 },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = 612;
      const contentWidth = pageWidth - 80;
      const leftMargin = 40;
      const labelWidth = 140;

      // ─── Logo & Title ─────────────────────────────────────────
      try {
        const logoData = readFileSync(LOGO_PATH);
        doc.image(logoData, leftMargin, 40, { width: 200 });
      } catch {
        logger.warn('Could not load logo for Project PDF');
        doc
          .font('Helvetica-Bold')
          .fontSize(16)
          .text('Spectra Electrical Contractors', leftMargin, 40);
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(18)
        .fillColor(HEADER_BG)
        .text('PROJECT REPORT', leftMargin, 45, {
          width: contentWidth,
          align: 'right',
        });

      // Divider
      let y = 95;
      doc
        .moveTo(leftMargin, y)
        .lineTo(leftMargin + contentWidth, y)
        .strokeColor(HEADER_BG)
        .lineWidth(2)
        .stroke();
      y += 16;

      // ─── Project Details ─────────────────────────────────────
      y = drawSectionHeading(doc, y, 'Project Details', leftMargin);

      const infoFields: [string, string][] = [
        ['Project Name:', data.project.name],
        ['Job Number:', data.project.jobNumber],
        ['Customer:', data.project.customerName],
        ['Project Manager:', data.project.projectManager || 'N/A'],
        ['Estimator:', data.project.estimator || 'N/A'],
        ['Status:', data.project.jobStatus],
        ['Site Address:', data.project.siteAddress || 'N/A'],
        ['Billing Address:', data.project.billingAddress || 'N/A'],
        ['Start Date:', data.project.startDate ? formatDate(data.project.startDate) : 'N/A'],
        [
          'Completion Deadline:',
          data.project.completionDeadline ? formatDate(data.project.completionDeadline) : 'N/A',
        ],
        ['Date Awarded:', data.project.dateAwarded ? formatDate(data.project.dateAwarded) : 'N/A'],
        ['Customer PO #:', data.project.customerPoNumber || 'N/A'],
        ['Estimate #:', data.project.estimateNumber || 'N/A'],
      ];

      if (data.includeFinancials) {
        if (data.project.bidAmount != null) {
          infoFields.push(['Bid Amount:', formatCurrency(data.project.bidAmount)]);
        }
        if (data.project.overhead) {
          infoFields.push(['Overhead:', `${data.project.overhead}%`]);
        }
        if (data.project.markup) {
          infoFields.push(['Markup:', `${data.project.markup}%`]);
        }
      }

      y = drawInfoFields(doc, y, infoFields, leftMargin, labelWidth);
      y += 12;

      // ─── General Contractor ──────────────────────────────────
      const hasGc =
        data.project.generalContractor ||
        data.project.generalContractorJobNumber ||
        data.project.generalContractorProjectManager ||
        data.project.generalContractorSuperIntendent;

      if (hasGc) {
        y = drawSectionHeading(doc, y, 'General Contractor', leftMargin);

        const gcFields: [string, string][] = [
          ['GC Name:', data.project.generalContractor || 'N/A'],
          ['GC Job #:', data.project.generalContractorJobNumber || 'N/A'],
          ['GC Office Phone:', data.project.generalContractorOfficePhoneNumber || 'N/A'],
          ['GC Project Manager:', data.project.generalContractorProjectManager || 'N/A'],
          ['GC PM Cell:', data.project.generalContractorProjectManagerCellNumber || 'N/A'],
          ['GC Superintendent:', data.project.generalContractorSuperIntendent || 'N/A'],
          ['GC Super. Cell:', data.project.generalContractorSuperIntendentCellNumber || 'N/A'],
        ];

        y = drawInfoFields(doc, y, gcFields, leftMargin, labelWidth);
        y += 12;
      }

      // ─── Financial Summary ───────────────────────────────────
      if (data.includeFinancials) {
        y = drawSectionHeading(doc, y, 'Financial Summary', leftMargin);

        const fs = data.financialSummary;

        // Project Amounts table
        const amtHeaders = ['Category', 'Amount'];
        const amtWidths = [300, 232];
        const amtRows: string[][] = [];
        if (fs.bidAmount != null) {
          amtRows.push(['Estimate Amount', formatCurrency(fs.bidAmount)]);
        }
        amtRows.push(
          ['Change Orders (Approved)', formatCurrency(fs.changeOrdersApproved)],
          ['T&M Amount', formatCurrency(fs.tmAmount)],
          ['Total Project Amount', formatCurrency(fs.totalProjectAmount)],
          ['', ''],
          ['Total Spent', formatCurrency(fs.totalSpent)],
          ['Amount Billed', formatCurrency(fs.bidAmountBilled)],
          ['Amount Received', formatCurrency(fs.bidAmountReceived)],
        );

        y = drawTable(doc, leftMargin, y, amtHeaders, amtRows, amtWidths);
        y += 16;

        // Budget vs Spent breakdown
        y = drawSectionHeading(doc, y, 'Budget vs Spent', leftMargin);

        const bvsHeaders = ['Category', 'Budget', 'Spent', 'Remaining'];
        const bvsWidths = [170, 120, 120, 122];
        const bvsRows: string[][] = [
          [
            'Labor',
            formatCurrency(fs.laborTotal),
            formatCurrency(fs.laborSpent),
            formatCurrency(fs.laborTotal - fs.laborSpent),
          ],
          [
            'Hours',
            fs.bidTotalHours != null ? fs.bidTotalHours.toFixed(2) : 'N/A',
            fs.totalHoursWorked.toFixed(2),
            fs.hoursRemaining.toFixed(2),
          ],
          [
            'Material',
            formatCurrency(fs.materialBudget),
            formatCurrency(fs.totalMaterial),
            formatCurrency(fs.materialBudget - fs.totalMaterial),
          ],
          [
            'Subcontractors',
            formatCurrency(fs.subcontractorBudget),
            formatCurrency(fs.totalSubcontractor),
            formatCurrency(fs.subcontractorBudget - fs.totalSubcontractor),
          ],
          [
            'Rentals',
            formatCurrency(fs.rentalBudget),
            formatCurrency(fs.totalRental),
            formatCurrency(fs.rentalBudget - fs.totalRental),
          ],
          [
            'Tools & General',
            formatCurrency(fs.toolsGeneralBudget),
            formatCurrency(fs.totalToolsGeneral),
            formatCurrency(fs.toolsGeneralBudget - fs.totalToolsGeneral),
          ],
        ];

        y = drawTable(doc, leftMargin, y, bvsHeaders, bvsRows, bvsWidths);
        y += 16;

        // Burdened Labor Cost breakdown
        y = drawSectionHeading(doc, y, 'Burdened Labor Cost', leftMargin);

        const blcHeaders = ['Component', 'Amount'];
        const blcWidths = [300, 232];
        const blcRows: string[][] = [
          ['Base Labor Cost', formatCurrency(fs.laborBaseCost)],
          ['Employer Benefits', formatCurrency(fs.laborEmployerBenefits)],
          ['Payroll Tax', formatCurrency(fs.laborPayrollTax)],
          ['Workers Comp', formatCurrency(fs.laborWorkersComp)],
          ['Fully Burdened Labor Cost', formatCurrency(fs.laborFullyBurdenedCost)],
        ];

        if (fs.bidAverageHourlyRate != null) {
          blcRows.push(
            ['', ''],
            ['Bid Avg Hourly Rate', formatCurrency(fs.bidAverageHourlyRate)],
            ['Current Avg Hourly Rate', formatCurrency(fs.currentAverageHourlyRate)],
          );
        }

        y = drawTable(doc, leftMargin, y, blcHeaders, blcRows, blcWidths);
        y += 16;
      }

      // ─── Labor Summary ───────────────────────────────────────
      y = drawSectionHeading(doc, y, 'Labor Summary', leftMargin);

      const laborHeaders = ['Type', 'Hours'];
      const laborWidths = [200, 100];
      const laborRows: string[][] = [
        ['Standard Time', data.laborSummary.totalStHours.toFixed(2)],
        ['Overtime', data.laborSummary.totalOtHours.toFixed(2)],
        ['Double Time', data.laborSummary.totalDtHours.toFixed(2)],
        [
          'Total Hours',
          (
            data.laborSummary.totalStHours +
            data.laborSummary.totalOtHours +
            data.laborSummary.totalDtHours
          ).toFixed(2),
        ],
      ];

      if (data.includeFinancials) {
        laborHeaders.push('Cost');
        laborWidths.push(120);
        laborRows[0].push('');
        laborRows[1].push('');
        laborRows[2].push('');
        laborRows[3].push(formatCurrency(data.laborSummary.totalLaborCost));
      }

      y = drawTable(doc, leftMargin, y, laborHeaders, laborRows, laborWidths);
      y += 16;

      // ─── Labor Entries ────────────────────────────────────────
      if (data.laborEntries.length > 0) {
        y = drawSectionHeading(doc, y, 'Time Entries', leftMargin);

        const teHeaders = ['Date', 'Employee', 'ST', 'OT', 'DT', 'Shift'];
        const teWidths = [80, 170, 60, 60, 60, 102];

        const teRows = data.laborEntries.map((e) => [
          formatDate(e.date),
          e.employeeName,
          e.stHours.toFixed(2),
          e.otHours.toFixed(2),
          e.dtHours.toFixed(2),
          e.shift,
        ]);

        y = drawTable(doc, leftMargin, y, teHeaders, teRows, teWidths);
        y += 16;
      }

      // ─── Credit Card / Material Expenses ─────────────────────
      if (data.materialEntries.length > 0) {
        y = drawSectionHeading(doc, y, 'Credit Card Expenses', leftMargin);

        const matHeaders = ['Date', 'Employee', 'Vendor', 'Amount', 'PO #', 'Description'];
        const matWidths = [65, 95, 95, 70, 60, 147];

        const matRows = data.materialEntries.map((m) => [
          formatDate(m.date),
          m.employeeName || '-',
          m.vendor,
          formatCurrency(m.amount),
          m.poNumber || '-',
          m.description
            ? m.description.length > 30
              ? m.description.substring(0, 27) + '...'
              : m.description
            : '-',
        ]);

        y = drawTable(doc, leftMargin, y, matHeaders, matRows, matWidths);
        y += 16;
      }

      // ─── Rental Entries ──────────────────────────────────────
      if (data.rentalEntries.length > 0) {
        y = drawSectionHeading(doc, y, 'Rental Entries', leftMargin);

        const rentalHeaders = ['Date', 'Employee', 'Vendor', 'Amount', 'PO #'];
        const rentalWidths = [80, 120, 150, 90, 92];

        const rentalRows = data.rentalEntries.map((r) => [
          formatDate(r.date),
          r.employeeName || '-',
          r.vendor,
          formatCurrency(r.amount),
          r.poNumber || '-',
        ]);

        y = drawTable(doc, leftMargin, y, rentalHeaders, rentalRows, rentalWidths);
        y += 16;
      }

      // ─── Subcontractor Entries ───────────────────────────────
      if (data.subcontractorEntries.length > 0) {
        y = drawSectionHeading(doc, y, 'Subcontractor Entries', leftMargin);

        const subHeaders = ['Employee', 'Subcontractor', 'Amount', 'PO #'];
        const subWidths = [130, 180, 100, 122];

        const subRows = data.subcontractorEntries.map((s) => [
          s.employeeName || '-',
          s.subcontractorName,
          formatCurrency(s.amount),
          s.poNumber || '-',
        ]);

        y = drawTable(doc, leftMargin, y, subHeaders, subRows, subWidths);
        y += 16;
      }

      // ─── Tools & General Entries ─────────────────────────────
      if (data.toolsGeneralEntries.length > 0) {
        y = drawSectionHeading(doc, y, 'Tools & General', leftMargin);

        const tgHeaders = ['Date', 'Employee', 'Vendor', 'Amount', 'PO #'];
        const tgWidths = [80, 120, 150, 90, 92];

        const tgRows = data.toolsGeneralEntries.map((t) => [
          formatDate(t.date),
          t.employeeName || '-',
          t.vendor,
          formatCurrency(t.amount),
          t.poNumber || '-',
        ]);

        y = drawTable(doc, leftMargin, y, tgHeaders, tgRows, tgWidths);
        y += 16;
      }

      // ─── Committed Costs ─────────────────────────────────────
      if (data.includeFinancials && data.committedCosts.length > 0) {
        y = drawSectionHeading(doc, y, 'Committed Costs', leftMargin);

        const ccHeaders = ['Vendor', 'Type', 'PO #', 'PO Amount', 'Invoiced', 'Ret. %', 'Retained'];
        const ccWidths = [120, 70, 60, 80, 80, 50, 72];

        const ccRows = data.committedCosts.map((cc) => [
          cc.vendorName,
          cc.costType,
          cc.poNumber || '-',
          formatCurrency(cc.poAmount),
          formatCurrency(cc.amountInvoiced),
          `${cc.retainagePercentage}%`,
          formatCurrency(cc.retainedAmount),
        ]);

        y = drawTable(doc, leftMargin, y, ccHeaders, ccRows, ccWidths);
        y += 16;
      }

      // ─── Change Orders ───────────────────────────────────────
      if (data.includeFinancials && data.changeOrders.length > 0) {
        y = drawSectionHeading(doc, y, 'Change Orders', leftMargin);

        const coHeaders = ['Date', 'Description', 'Amount', 'Status'];
        const coWidths = [80, 252, 100, 100];

        const coRows = data.changeOrders.map((co) => [
          co.dateCompleted ? formatDate(co.dateCompleted) : '-',
          co.description
            ? co.description.length > 50
              ? co.description.substring(0, 47) + '...'
              : co.description
            : '-',
          formatCurrency(co.amount),
          co.isApproved ? 'Approved' : 'Pending',
        ]);

        y = drawTable(doc, leftMargin, y, coHeaders, coRows, coWidths);
        y += 16;
      }

      // ─── T&M Sheets Summary ──────────────────────────────────
      if (data.tmSheetsSummary.length > 0) {
        y = drawSectionHeading(doc, y, 'T&M Sheets', leftMargin);

        const tmHeaders = ['T&M #', 'Description', 'Employees', 'Status', 'Created'];
        const tmWidths = [60, 202, 70, 100, 100];

        const tmRows = data.tmSheetsSummary.map((tm) => [
          `SEC-${tm.tmNumber}`,
          tm.description || '-',
          tm.employeeCount.toString(),
          tm.status,
          formatDate(tm.createdAt),
        ]);

        y = drawTable(doc, leftMargin, y, tmHeaders, tmRows, tmWidths);
        y += 16;
      }

      // ─── Daily Logs ──────────────────────────────────────────
      if (data.dailyLogsSummary.length > 0) {
        y = drawSectionHeading(doc, y, 'Daily Logs', leftMargin);

        const dlHeaders = ['Date', 'Employee', 'Weather', 'Temp', 'Delays', 'Notes'];
        const dlWidths = [70, 100, 80, 50, 100, 132];

        const dlRows = data.dailyLogsSummary.map((dl) => [
          formatDate(dl.date),
          dl.employeeName,
          dl.weatherConditions || '-',
          dl.temperature || '-',
          dl.projectDelays
            ? dl.projectDelays.length > 20
              ? dl.projectDelays.substring(0, 17) + '...'
              : dl.projectDelays
            : '-',
          dl.notes ? (dl.notes.length > 30 ? dl.notes.substring(0, 27) + '...' : dl.notes) : '-',
        ]);

        y = drawTable(doc, leftMargin, y, dlHeaders, dlRows, dlWidths);
        y += 16;
      }

      // ─── Billing ─────────────────────────────────────────────
      if (data.includeFinancials && data.billingEntries.length > 0) {
        y = drawSectionHeading(doc, y, 'Billing', leftMargin);

        const billHeaders = [
          'Date Billed',
          'Amount Billed',
          'Date Received',
          'Amount Received',
          'QB Invoice #',
        ];
        const billWidths = [90, 110, 90, 110, 132];

        const billRows = data.billingEntries.map((b) => [
          formatDate(b.dateBilled),
          formatCurrency(b.amountBilled),
          b.dateReceived ? formatDate(b.dateReceived) : '-',
          b.amountReceived != null ? formatCurrency(b.amountReceived) : '-',
          b.quickbooksInvoiceNumber || '-',
        ]);

        y = drawTable(doc, leftMargin, y, billHeaders, billRows, billWidths);
        y += 16;
      }

      // ─── Footer ──────────────────────────────────────────────
      y = checkPageBreak(doc, y + 20, 30);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#999999')
        .text(`Generated on ${new Date().toLocaleDateString('en-US')}`, leftMargin, y, {
          width: contentWidth,
          align: 'center',
        });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
