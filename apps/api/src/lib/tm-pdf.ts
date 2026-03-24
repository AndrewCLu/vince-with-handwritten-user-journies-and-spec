import PDFDocument from 'pdfkit';
import sharp from 'sharp';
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

/**
 * Splits an address into display lines. Handles both newline-separated
 * and comma-separated addresses (e.g., "242 State St, Aston, PA 19014").
 */
function formatAddressForPdf(address: string): string[] {
  if (!address) return [];
  // If address already has newlines, use those
  if (address.includes('\n')) return address.split('\n');
  const parts = address.split(',').map((p) => p.trim());
  if (parts.length <= 1) return [address];
  if (parts.length === 2) return parts;
  // Last two parts are typically "City" and "State Zip"
  const street = parts.slice(0, -2).join(', ');
  const cityStateZip = parts.slice(-2).join(', ');
  return [street, cityStateZip];
}

interface PdfEmployeeEntry {
  employeeName: string;
  date: Date;
  straightTimeHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
}

interface PdfEquipmentEntry {
  equipment: string;
  date: Date;
  unitOfMeasure: string | null;
  quantity: number;
}

interface PdfMaterialEntry {
  material: string;
  date: Date;
  unitOfMeasure: string | null;
  quantity: number;
}

interface PdfSubcontractorEntry {
  subcontractor: string;
  date: Date;
  hours: number | null;
}

interface PdfOtherEntry {
  name: string;
  description: string | null;
  quantity: number;
  unitOfMeasure: string | null;
  total: number | null;
  date: Date;
}

export interface TmSheetPdfData {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  tmNumber: number;
  projectName: string;
  projectJobNumber: string;
  projectSiteAddress: string | null;
  customerName: string;
  customerAddress: string;
  description: string | null;
  customerRepresentativeName: string | null;
  signerName: string | null;
  signatureUrl: string | null;
  spectraSignerName: string | null;
  spectraSignatureUrl: string | null;
  pictureUrls: string[];
  laborPhotos: string[];
  materialPhotos: string[];
  equipmentPhotos: string[];
  subcontractorPhotos: string[];
  otherPhotos: string[];
  employees: PdfEmployeeEntry[];
  equipment: PdfEquipmentEntry[];
  materials: PdfMaterialEntry[];
  subcontractors: PdfSubcontractorEntry[];
  others: PdfOtherEntry[];
  createdAt: Date;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  });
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

/**
 * Draws a diagonal "DRAFT - SIGNATURE PENDING" watermark on the current page.
 */
function drawWatermark(doc: PDFKit.PDFDocument): void {
  const pageWidth = 612;
  const pageHeight = 792;

  doc.save();
  doc.opacity(0.12);
  doc.fillColor('#999999');
  doc.fontSize(48);
  doc.font('Helvetica-Bold');

  // Draw at center of page, rotated diagonally
  const centerX = pageWidth / 2;
  const centerY = pageHeight / 2;
  doc.translate(centerX, centerY);
  doc.rotate(-45, { origin: [0, 0] });
  doc.text('DRAFT - SIGNATURE PENDING', -240, -24, {
    align: 'center',
    width: 480,
  });

  doc.restore();
}

/**
 * Generates a PDF for a T&M sheet and returns it as a Buffer.
 * @param data - The T&M sheet data to render.
 * @param watermark - If true, draws a diagonal "DRAFT - SIGNATURE PENDING" watermark on each page.
 */
export async function generateTmSheetPdf(
  data: TmSheetPdfData,
  watermark?: boolean,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    (async () => {
      try {
        const doc = new PDFDocument({
          size: 'LETTER',
          margins: { top: 40, bottom: 40, left: 40, right: 40 },
        });

        const chunks: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const pageWidth = 612; // Letter width in points
        const contentWidth = pageWidth - 80; // margins
        const leftMargin = 40;

        // Draw watermark on every page if enabled
        if (watermark) {
          drawWatermark(doc);
          doc.on('pageAdded', () => drawWatermark(doc));
        }

        // ─── PAGE 1: Main content ───────────────────────────────────

        // Logo (top-left)
        try {
          const logoData = readFileSync(LOGO_PATH);
          doc.image(logoData, leftMargin, 40, { width: 200 });
        } catch {
          logger.warn('Could not load logo for T&M PDF');
          doc.font('Helvetica-Bold').fontSize(16).text(data.companyName, leftMargin, 40);
        }

        // T&M Tag title (top-right)
        doc
          .font('Helvetica-Bold')
          .fontSize(18)
          .fillColor(HEADER_BG)
          .text('TIME AND MATERIAL TAG', leftMargin, 45, {
            width: contentWidth,
            align: 'right',
          });
        doc
          .font('Helvetica-Bold')
          .fontSize(14)
          .fillColor('#000000')
          .text(`SEC-${data.tmNumber}`, leftMargin, 68, {
            width: contentWidth,
            align: 'right',
          });

        // Divider line
        let y = 95;
        doc
          .moveTo(leftMargin, y)
          .lineTo(leftMargin + contentWidth, y)
          .strokeColor(HEADER_BG)
          .lineWidth(2)
          .stroke();
        y += 12;

        // Project info section
        doc.font('Helvetica').fontSize(10).fillColor('#000000');

        const labelWidth = 120;
        const infoFields = [
          ['Project:', `${data.projectJobNumber} - ${data.projectName}`],
          ['Project Address:', data.projectSiteAddress || 'N/A'],
          ['Date(s) of Work:', getDateRange(data)],
          ['Job Number:', data.projectJobNumber],
        ];

        for (const [label, value] of infoFields) {
          doc.font('Helvetica-Bold').text(label, leftMargin, y, { continued: false });
          doc.font('Helvetica').text(value, leftMargin + labelWidth, y);
          y += 16;
        }
        y += 8;

        // Two-column: Our Info | Customer Info
        const colWidth = contentWidth / 2;

        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor(HEADER_BG)
          .text('Our Information', leftMargin, y);
        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor(HEADER_BG)
          .text('Customer Information', leftMargin + colWidth, y);
        y += 16;

        doc.font('Helvetica').fontSize(9).fillColor('#000000');
        doc.text(data.companyName, leftMargin, y);
        doc.text(data.customerName, leftMargin + colWidth, y);
        y += 12;
        const addressLines = data.companyAddress.split('\n');
        for (const line of addressLines) {
          doc.text(line, leftMargin, y);
          y += 12;
        }
        // Customer address (may have multiple lines or comma-separated)
        const customerAddressLines = formatAddressForPdf(data.customerAddress);
        let custY = y - 12 * addressLines.length + 12;
        for (const line of customerAddressLines) {
          doc.text(line, leftMargin + colWidth, custY);
          custY += 12;
        }
        doc.text(data.companyPhone, leftMargin, y);
        y = Math.max(y, custY) + 16;

        // Description
        if (data.description) {
          doc
            .font('Helvetica-Bold')
            .fontSize(11)
            .fillColor(HEADER_BG)
            .text('Description of Work', leftMargin, y);
          y += 16;
          doc
            .font('Helvetica')
            .fontSize(9)
            .fillColor('#000000')
            .text(data.description, leftMargin, y, { width: contentWidth });
          y = doc.y + 12;
        }

        // ─── Labor Table ─────────────────────────────────────────
        if (data.employees.length > 0) {
          y = checkPageBreak(doc, y, 60);
          doc.font('Helvetica-Bold').fontSize(11).fillColor(HEADER_BG).text('Labor', leftMargin, y);
          y += 16;

          const laborHeaders = ['Worker', 'Date', 'Qty', 'ST', 'OT', 'DT', 'Total'];
          const laborWidths = [150, 80, 40, 55, 55, 55, 55];

          const laborRows = data.employees.map((e) => {
            const total = e.straightTimeHours + e.overtimeHours + e.doubleTimeHours;
            return [
              e.employeeName,
              formatDate(e.date),
              '1',
              e.straightTimeHours.toString(),
              e.overtimeHours.toString(),
              e.doubleTimeHours.toString(),
              total.toString(),
            ];
          });

          // Totals row
          const totalST = data.employees.reduce((sum, e) => sum + e.straightTimeHours, 0);
          const totalOT = data.employees.reduce((sum, e) => sum + e.overtimeHours, 0);
          const totalDT = data.employees.reduce((sum, e) => sum + e.doubleTimeHours, 0);
          const totalAll = totalST + totalOT + totalDT;
          laborRows.push([
            'TOTALS',
            '',
            '',
            totalST.toString(),
            totalOT.toString(),
            totalDT.toString(),
            totalAll.toString(),
          ]);

          y = drawTable(doc, leftMargin, y, laborHeaders, laborRows, laborWidths);
          y += 16;
        }

        // ─── Material Table ──────────────────────────────────────
        if (data.materials.length > 0) {
          y = checkPageBreak(doc, y, 60);
          doc
            .font('Helvetica-Bold')
            .fontSize(11)
            .fillColor(HEADER_BG)
            .text('Materials', leftMargin, y);
          y += 16;

          const matHeaders = ['Material', 'Date', 'Unit of Measure', 'Qty'];
          const matWidths = [200, 100, 120, 70];

          const matRows = data.materials.map((m) => [
            m.material,
            formatDate(m.date),
            m.unitOfMeasure || '-',
            m.quantity.toString(),
          ]);

          y = drawTable(doc, leftMargin, y, matHeaders, matRows, matWidths);
          y += 16;
        }

        // ─── Equipment Table ─────────────────────────────────────
        if (data.equipment.length > 0) {
          y = checkPageBreak(doc, y, 60);
          doc
            .font('Helvetica-Bold')
            .fontSize(11)
            .fillColor(HEADER_BG)
            .text('Equipment', leftMargin, y);
          y += 16;

          const eqHeaders = ['Equipment', 'Date', 'Unit of Measure', 'Qty'];
          const eqWidths = [200, 100, 120, 70];

          const eqRows = data.equipment.map((e) => [
            e.equipment,
            formatDate(e.date),
            e.unitOfMeasure || '-',
            e.quantity.toString(),
          ]);

          y = drawTable(doc, leftMargin, y, eqHeaders, eqRows, eqWidths);
          y += 16;
        }

        // ─── Subcontractors Table ────────────────────────────────
        if (data.subcontractors.length > 0) {
          y = checkPageBreak(doc, y, 60);
          doc
            .font('Helvetica-Bold')
            .fontSize(11)
            .fillColor(HEADER_BG)
            .text('Subcontractors', leftMargin, y);
          y += 16;

          const subHeaders = ['Subcontractor', 'Date'];
          const subWidths = [310, 180];

          const subRows = data.subcontractors.map((s) => [s.subcontractor, formatDate(s.date)]);

          y = drawTable(doc, leftMargin, y, subHeaders, subRows, subWidths);
          y += 16;
        }

        // ─── Other Table ────────────────────────────────────────
        if (data.others.length > 0) {
          y = checkPageBreak(doc, y, 60);
          doc.font('Helvetica-Bold').fontSize(11).fillColor(HEADER_BG).text('Other', leftMargin, y);
          y += 16;

          const otherHeaders = ['Name', 'Date', 'Unit', 'Qty', 'Total'];
          const otherWidths = [180, 90, 80, 70, 70];

          const otherRows = data.others.map((o) => [
            o.name,
            formatDate(o.date),
            o.unitOfMeasure || '-',
            o.quantity.toString(),
            o.total != null ? o.total.toFixed(2) : '-',
          ]);

          y = drawTable(doc, leftMargin, y, otherHeaders, otherRows, otherWidths);
          y += 16;
        }

        // ─── ACKNOWLEDGEMENT PAGE: Both Signatures ──────────────
        const hasCustomerSig =
          data.signatureUrl || data.customerRepresentativeName || data.signerName;
        const hasSpectraSig = data.spectraSignatureUrl || data.spectraSignerName;

        if (hasCustomerSig || hasSpectraSig) {
          doc.addPage();
          let sigY = 60;
          const colHalf = contentWidth / 2 - 10;

          doc
            .font('Helvetica-Bold')
            .fontSize(14)
            .fillColor(HEADER_BG)
            .text('Acknowledgement', leftMargin, sigY, {
              width: contentWidth,
              align: 'center',
            });
          sigY += 30;

          doc
            .font('Helvetica')
            .fontSize(10)
            .fillColor('#000000')
            .text(
              'By signing below, the parties acknowledge the work described in this Time and Material Tag.',
              leftMargin,
              sigY,
              { width: contentWidth, align: 'center' },
            );
          sigY += 40;

          // Side-by-side signature blocks
          const leftX = leftMargin;
          const rightX = leftMargin + colHalf + 20;
          const sigWidth = colHalf;

          // Helper to draw a signature block in a column
          async function drawSignatureBlock(
            x: number,
            startY: number,
            width: number,
            title: string,
            sigUrl: string | null,
            signerName: string | null,
            roleLabel: string,
          ): Promise<number> {
            let blockY = startY;

            doc
              .font('Helvetica-Bold')
              .fontSize(10)
              .fillColor(HEADER_BG)
              .text(title, x, blockY, { width, align: 'center' });
            blockY += 20;

            // Signature image
            if (sigUrl) {
              try {
                const response = await fetch(sigUrl);
                if (response.ok) {
                  const buffer = Buffer.from(await response.arrayBuffer());
                  const imgWidth = Math.min(width - 20, 220);
                  const imgX = x + (width - imgWidth) / 2;
                  doc.image(buffer, imgX, blockY, {
                    width: imgWidth,
                    height: 80,
                    fit: [imgWidth, 80],
                  });
                  blockY += 90;
                }
              } catch {
                logger.warn(`Could not fetch ${title} signature image for T&M PDF`);
              }

              // Signature line
              doc
                .moveTo(x + 10, blockY)
                .lineTo(x + width - 10, blockY)
                .strokeColor('#000000')
                .lineWidth(0.5)
                .stroke();
              blockY += 4;
              doc
                .font('Helvetica')
                .fontSize(8)
                .fillColor('#666666')
                .text('Signature', x + 10, blockY, { width: width - 20, align: 'center' });
              blockY += 16;
            }

            // Name + line
            if (signerName) {
              doc
                .font('Helvetica')
                .fontSize(10)
                .fillColor('#000000')
                .text(signerName, x + 10, blockY, { width: width - 20, align: 'center' });
              blockY += 4;
              doc
                .moveTo(x + 10, blockY + 10)
                .lineTo(x + width - 10, blockY + 10)
                .strokeColor('#000000')
                .lineWidth(0.5)
                .stroke();
              blockY += 14;
              doc
                .font('Helvetica')
                .fontSize(8)
                .fillColor('#666666')
                .text(roleLabel, x + 10, blockY, { width: width - 20, align: 'center' });
              blockY += 16;
            }

            // Date
            doc
              .font('Helvetica')
              .fontSize(10)
              .fillColor('#000000')
              .text(formatDate(data.createdAt), x + 10, blockY, {
                width: width - 20,
                align: 'center',
              });
            blockY += 4;
            doc
              .moveTo(x + 10, blockY + 10)
              .lineTo(x + width - 10, blockY + 10)
              .strokeColor('#000000')
              .lineWidth(0.5)
              .stroke();
            blockY += 14;
            doc
              .font('Helvetica')
              .fontSize(8)
              .fillColor('#666666')
              .text('Date', x + 10, blockY, { width: width - 20, align: 'center' });
            blockY += 16;

            return blockY;
          }

          // Draw both columns
          const [leftEnd, rightEnd] = await Promise.all([
            hasCustomerSig
              ? drawSignatureBlock(
                  leftX,
                  sigY,
                  sigWidth,
                  'Customer',
                  data.signatureUrl,
                  data.signerName || data.customerRepresentativeName,
                  'Customer Representative',
                )
              : Promise.resolve(sigY),
            hasSpectraSig
              ? drawSignatureBlock(
                  rightX,
                  sigY,
                  sigWidth,
                  'Spectra',
                  data.spectraSignatureUrl,
                  data.spectraSignerName,
                  'Spectra Representative',
                )
              : Promise.resolve(sigY),
          ]);

          // Use the max of both columns for any content below
          void leftEnd;
          void rightEnd;
        }

        // ─── PHOTO PAGES (per-section) ─────────────────────────
        const photoSections: { label: string; urls: string[] }[] = [
          { label: 'Labor Photos', urls: data.laborPhotos },
          { label: 'Material Invoices', urls: data.materialPhotos },
          { label: 'Equipment Invoices', urls: data.equipmentPhotos },
          { label: 'Subcontractor Invoices', urls: data.subcontractorPhotos },
          { label: 'Other Invoices', urls: data.otherPhotos },
        ];

        // Collect all per-section URLs to exclude from legacy pictureUrls
        const sectionUrlSet = new Set([
          ...data.laborPhotos,
          ...data.materialPhotos,
          ...data.equipmentPhotos,
          ...data.subcontractorPhotos,
          ...data.otherPhotos,
        ]);
        const legacyPhotos = data.pictureUrls.filter((url) => !sectionUrlSet.has(url));
        if (legacyPhotos.length > 0) {
          photoSections.push({ label: 'Photos', urls: legacyPhotos });
        }

        for (const section of photoSections) {
          if (section.urls.length === 0) continue;
          for (let i = 0; i < section.urls.length; i++) {
            const url = section.urls[i];
            try {
              const imgResponse = await fetch(url);
              if (!imgResponse.ok) continue;
              const rawBuffer = Buffer.from(await imgResponse.arrayBuffer());

              // PDFKit only supports PNG and JPEG. Convert other formats (WebP, etc.) to PNG.
              let imgBuffer: Buffer;
              const contentType = imgResponse.headers.get('content-type') ?? '';
              const isPngOrJpeg =
                contentType.includes('png') ||
                contentType.includes('jpeg') ||
                contentType.includes('jpg');
              if (isPngOrJpeg) {
                imgBuffer = rawBuffer;
              } else {
                imgBuffer = await sharp(rawBuffer).png().toBuffer();
              }

              doc.addPage();
              // Print section header on the first photo of each section
              if (i === 0) {
                doc
                  .font('Helvetica-Bold')
                  .fontSize(12)
                  .fillColor(HEADER_BG)
                  .text(section.label, leftMargin, 40, { width: contentWidth });
                doc.image(imgBuffer, leftMargin, 60, {
                  fit: [contentWidth, 680],
                  align: 'center',
                  valign: 'center',
                });
              } else {
                doc.image(imgBuffer, leftMargin, 40, {
                  fit: [contentWidth, 700],
                  align: 'center',
                  valign: 'center',
                });
              }
            } catch (err) {
              logger.warn({ url, error: err }, 'Could not add photo to T&M PDF');
            }
          }
        }

        doc.end();
      } catch (error) {
        reject(error);
      }
    })();
  });
}

/** Get the date range string from employee entries. */
function getDateRange(data: TmSheetPdfData): string {
  const allDates = [
    ...data.employees.map((e) => e.date),
    ...data.equipment.map((e) => e.date),
    ...data.materials.map((m) => m.date),
    ...data.subcontractors.map((s) => s.date),
    ...data.others.map((o) => o.date),
  ];

  if (allDates.length === 0) return formatDate(data.createdAt);

  const sorted = allDates.sort((a, b) => a.getTime() - b.getTime());
  const first = formatDate(sorted[0]);
  const last = formatDate(sorted[sorted.length - 1]);
  return first === last ? first : `${first} - ${last}`;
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
