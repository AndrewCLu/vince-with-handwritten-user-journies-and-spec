import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';
import { logger } from './logging.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const LOGO_PATH = join(__dirname, '../../assets/spectra-logo.png');

// Colors (matching T&M PDF style)
const HEADER_BG = '#1a237e';
const HEADER_TEXT = '#FFFFFF';
const LIGHT_ROW_BG = '#f5f5f5';
const BORDER_COLOR = '#cccccc';
const SECTION_HEADER_BG = '#e8eaf6';

export interface TimesheetPdfData {
  weekStartDate: string;
  weekEndDate: string;
  sheetCreatedBy: string;
  status: string;
  entries: {
    employeeName: string;
    employeeNumber: string;
    projectName: string;
    projectJobNumber: string;
    date: string;
    weekday: string;
    standardTimeHours: number;
    overtimeHours: number;
    doubleTimeHours: number;
    ptoVacationHours: number;
    ptoHolidayHours: number;
    ptoSickHours: number;
    ptoPersonalHours: number;
  }[];
}

const WEEKDAY_ORDER = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];
function formatWeekRange(startDate: string, endDate: string): string {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
  return `${start.toLocaleDateString('en-US', opts)} - ${end.toLocaleDateString('en-US', opts)}`;
}

interface EmployeeProjectGroup {
  employeeName: string;
  employeeNumber: string;
  projectName: string;
  projectJobNumber: string;
  // hours by weekday
  days: Record<string, { st: number; ot: number; dt: number; pto: number }>;
  totalSt: number;
  totalOt: number;
  totalDt: number;
  totalPto: number;
}

/**
 * Groups entries by employee + project, aggregating hours by weekday.
 */
function groupEntries(entries: TimesheetPdfData['entries']): EmployeeProjectGroup[] {
  const map = new Map<string, EmployeeProjectGroup>();

  for (const entry of entries) {
    const key = `${entry.employeeNumber}|${entry.projectJobNumber}`;
    let group = map.get(key);
    if (!group) {
      group = {
        employeeName: entry.employeeName,
        employeeNumber: entry.employeeNumber,
        projectName: entry.projectName,
        projectJobNumber: entry.projectJobNumber,
        days: {},
        totalSt: 0,
        totalOt: 0,
        totalDt: 0,
        totalPto: 0,
      };
      for (const wd of WEEKDAY_ORDER) {
        group.days[wd] = { st: 0, ot: 0, dt: 0, pto: 0 };
      }
      map.set(key, group);
    }

    const wd = entry.weekday;
    if (group.days[wd]) {
      group.days[wd].st += entry.standardTimeHours;
      group.days[wd].ot += entry.overtimeHours;
      group.days[wd].dt += entry.doubleTimeHours;
      const pto =
        entry.ptoVacationHours +
        entry.ptoHolidayHours +
        entry.ptoSickHours +
        entry.ptoPersonalHours;
      group.days[wd].pto += pto;
    }

    group.totalSt += entry.standardTimeHours;
    group.totalOt += entry.overtimeHours;
    group.totalDt += entry.doubleTimeHours;
    group.totalPto +=
      entry.ptoVacationHours + entry.ptoHolidayHours + entry.ptoSickHours + entry.ptoPersonalHours;
  }

  // Sort by employee name, then project
  const groups = Array.from(map.values());
  groups.sort((a, b) => {
    const nameCompare = a.employeeName.localeCompare(b.employeeName);
    if (nameCompare !== 0) return nameCompare;
    return a.projectJobNumber.localeCompare(b.projectJobNumber);
  });

  return groups;
}

/** Check if we need a page break, and add one if so. */
function checkPageBreak(doc: PDFKit.PDFDocument, y: number, requiredSpace: number): number {
  const pageHeight = 792;
  const bottomMargin = 40;
  if (y + requiredSpace > pageHeight - bottomMargin) {
    doc.addPage();
    return 60;
  }
  return y;
}

/**
 * Generates a PDF for a timesheet and returns it as a Buffer.
 */
export async function generateTimesheetPdf(data: TimesheetPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'LETTER',
        layout: 'landscape',
        margins: { top: 40, bottom: 40, left: 30, right: 30 },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = 792; // Landscape letter width
      const contentWidth = pageWidth - 60; // left + right margins
      const leftMargin = 30;

      // ── HEADER ──────────────────────────────────────────────

      // Logo
      try {
        const logoData = readFileSync(LOGO_PATH);
        doc.image(logoData, leftMargin, 30, { width: 160 });
      } catch {
        logger.warn('Could not load logo for timesheet PDF');
        doc
          .font('Helvetica-Bold')
          .fontSize(14)
          .text('Spectra Electrical Construction LLC', leftMargin, 35);
      }

      // Title
      doc
        .font('Helvetica-Bold')
        .fontSize(16)
        .fillColor(HEADER_BG)
        .text('WEEKLY TIME SHEET', leftMargin, 35, {
          width: contentWidth,
          align: 'right',
        });

      // Week range and status
      const weekRange = formatWeekRange(data.weekStartDate, data.weekEndDate);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#000000')
        .text(`Week: ${weekRange}`, leftMargin, 55, {
          width: contentWidth,
          align: 'right',
        });
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#666666')
        .text(`Status: ${data.status.replace(/_/g, ' ')}`, leftMargin, 68, {
          width: contentWidth,
          align: 'right',
        });

      // Divider
      let y = 85;
      doc
        .moveTo(leftMargin, y)
        .lineTo(leftMargin + contentWidth, y)
        .strokeColor(HEADER_BG)
        .lineWidth(2)
        .stroke();
      y += 14;

      // ── TABLE ──────────────────────────────────────────────

      const groups = groupEntries(data.entries);

      // Column widths for landscape layout
      // Employee | Project | Mon | Tue | Wed | Thu | Fri | Sat | Sun | Total ST | Total OT | Total DT | Total PTO
      const colWidths = [
        110, // Employee
        90, // Project
        50,
        50,
        50,
        50,
        50,
        50,
        50, // Mon-Sun
        55, // Total ST
        55, // Total OT
        55, // Total DT
        50, // Total PTO
      ];
      const totalTableWidth = colWidths.reduce((a, b) => a + b, 0);

      // Adjust left margin to center table
      const tableLeft = leftMargin + (contentWidth - totalTableWidth) / 2;

      // Draw table header
      const headerHeight = 28;
      const headerFontSize = 7;
      const padding = 3;

      doc.save();
      doc.rect(tableLeft, y, totalTableWidth, headerHeight).fill(HEADER_BG);
      doc.font('Helvetica-Bold').fontSize(headerFontSize).fillColor(HEADER_TEXT);

      const headers = [
        'Employee',
        'Project',
        'Mon',
        'Tue',
        'Wed',
        'Thu',
        'Fri',
        'Sat',
        'Sun',
        'Total ST',
        'Total OT',
        'Total DT',
        'Total PTO',
      ];

      let colX = tableLeft;
      for (let i = 0; i < headers.length; i++) {
        doc.text(headers[i], colX + padding, y + 9, {
          width: colWidths[i] - padding * 2,
          align: i >= 2 ? 'center' : 'left',
        });
        colX += colWidths[i];
      }
      doc.restore();
      y += headerHeight;

      // Sub-header row (shows type labels: ST/OT/DT for day columns)
      const subHeaderHeight = 16;
      doc.save();
      doc.rect(tableLeft, y, totalTableWidth, subHeaderHeight).fill(SECTION_HEADER_BG);
      doc.font('Helvetica').fontSize(6).fillColor('#555555');

      colX = tableLeft;
      // Skip employee and project columns
      colX += colWidths[0] + colWidths[1];
      for (let i = 2; i <= 8; i++) {
        const cellWidth = colWidths[i];
        // Show ST/OT/DT labels under each day
        doc.text('ST/OT/DT', colX + 2, y + 4, {
          width: cellWidth - 4,
          align: 'center',
        });
        colX += cellWidth;
      }
      doc.restore();
      y += subHeaderHeight;

      // Data rows
      const rowHeight = 20;
      const dataFontSize = 7;

      let grandTotalSt = 0;
      let grandTotalOt = 0;
      let grandTotalDt = 0;
      let grandTotalPto = 0;

      for (let r = 0; r < groups.length; r++) {
        y = checkPageBreak(doc, y, rowHeight + 10);

        const group = groups[r];

        // Alternating row background
        if (r % 2 === 1) {
          doc.save();
          doc.rect(tableLeft, y, totalTableWidth, rowHeight).fill(LIGHT_ROW_BG);
          doc.restore();
        }

        doc.font('Helvetica').fontSize(dataFontSize).fillColor('#000000');

        colX = tableLeft;

        // Employee name
        doc.text(group.employeeName, colX + padding, y + 6, {
          width: colWidths[0] - padding * 2,
          align: 'left',
        });
        colX += colWidths[0];

        // Project
        doc.text(group.projectJobNumber, colX + padding, y + 6, {
          width: colWidths[1] - padding * 2,
          align: 'left',
        });
        colX += colWidths[1];

        // Day columns (Mon-Sun): show ST/OT/DT combined
        for (let d = 0; d < WEEKDAY_ORDER.length; d++) {
          const wd = WEEKDAY_ORDER[d];
          const dayData = group.days[wd];
          const totalDay = dayData.st + dayData.ot + dayData.dt + dayData.pto;
          let label = '';
          if (totalDay > 0) {
            const parts: string[] = [];
            if (dayData.st > 0) parts.push(dayData.st.toString());
            else parts.push('-');
            if (dayData.ot > 0) parts.push(dayData.ot.toString());
            else parts.push('-');
            if (dayData.dt > 0) parts.push(dayData.dt.toString());
            else parts.push('-');
            label = parts.join('/');
          }
          doc.text(label, colX + 2, y + 6, {
            width: colWidths[2 + d] - 4,
            align: 'center',
          });
          colX += colWidths[2 + d];
        }

        // Total ST
        doc.text(group.totalSt > 0 ? group.totalSt.toString() : '-', colX + padding, y + 6, {
          width: colWidths[9] - padding * 2,
          align: 'center',
        });
        colX += colWidths[9];

        // Total OT
        doc.text(group.totalOt > 0 ? group.totalOt.toString() : '-', colX + padding, y + 6, {
          width: colWidths[10] - padding * 2,
          align: 'center',
        });
        colX += colWidths[10];

        // Total DT
        doc.text(group.totalDt > 0 ? group.totalDt.toString() : '-', colX + padding, y + 6, {
          width: colWidths[11] - padding * 2,
          align: 'center',
        });
        colX += colWidths[11];

        // Total PTO
        doc.text(group.totalPto > 0 ? group.totalPto.toString() : '-', colX + padding, y + 6, {
          width: colWidths[12] - padding * 2,
          align: 'center',
        });

        grandTotalSt += group.totalSt;
        grandTotalOt += group.totalOt;
        grandTotalDt += group.totalDt;
        grandTotalPto += group.totalPto;

        y += rowHeight;
      }

      // ── TOTALS ROW ────────────────────────────────────────

      y = checkPageBreak(doc, y, 26);

      doc.save();
      doc.rect(tableLeft, y, totalTableWidth, 22).fill(HEADER_BG);
      doc.font('Helvetica-Bold').fontSize(8).fillColor(HEADER_TEXT);

      colX = tableLeft;
      doc.text('TOTALS', colX + padding, y + 6, {
        width: colWidths[0] - padding * 2,
        align: 'left',
      });
      colX += colWidths[0] + colWidths[1]; // Skip project column

      // Day totals
      for (let d = 0; d < WEEKDAY_ORDER.length; d++) {
        const wd = WEEKDAY_ORDER[d];
        let daySt = 0;
        let dayOt = 0;
        let dayDt = 0;
        for (const group of groups) {
          daySt += group.days[wd].st;
          dayOt += group.days[wd].ot;
          dayDt += group.days[wd].dt;
        }
        const dayTotal = daySt + dayOt + dayDt;
        doc.text(dayTotal > 0 ? dayTotal.toString() : '-', colX + 2, y + 6, {
          width: colWidths[2 + d] - 4,
          align: 'center',
        });
        colX += colWidths[2 + d];
      }

      // Grand totals
      doc.text(grandTotalSt.toString(), colX + padding, y + 6, {
        width: colWidths[9] - padding * 2,
        align: 'center',
      });
      colX += colWidths[9];

      doc.text(grandTotalOt.toString(), colX + padding, y + 6, {
        width: colWidths[10] - padding * 2,
        align: 'center',
      });
      colX += colWidths[10];

      doc.text(grandTotalDt.toString(), colX + padding, y + 6, {
        width: colWidths[11] - padding * 2,
        align: 'center',
      });
      colX += colWidths[11];

      doc.text(grandTotalPto.toString(), colX + padding, y + 6, {
        width: colWidths[12] - padding * 2,
        align: 'center',
      });

      doc.restore();
      y += 22;

      // Bottom border
      doc.save();
      doc
        .moveTo(tableLeft, y)
        .lineTo(tableLeft + totalTableWidth, y)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.5)
        .stroke();
      doc.restore();

      // ── FOOTER ─────────────────────────────────────────────

      y += 20;
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#999999')
        .text(
          `Generated on ${new Date().toLocaleDateString('en-US')} | Spectra Electrical Construction LLC`,
          leftMargin,
          y,
          { width: contentWidth, align: 'center' },
        );

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
