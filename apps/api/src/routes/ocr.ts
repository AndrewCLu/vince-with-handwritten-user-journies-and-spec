import { Router } from 'express';
import { logger } from '../lib/logging.js';
import { requireAuth } from '../middleware/auth.js';
import { extractReceiptData, extractInvoiceData } from '../lib/reducto.js';
import { getDownloadUrl } from '../lib/storage.js';
import {
  extractReceiptSchema,
  extractInvoiceSchema,
  type ExtractReceiptResponse,
  type ExtractInvoiceResponse,
} from '@spectra/shared';

const router = Router();

/**
 * POST /api/ocr/extract-receipt
 * Extracts receipt fields (date, vendor, amount, poNumber) from a document via Reducto OCR.
 * If Reducto is not configured, returns zeroed-out mock data.
 *
 * Request body: { fileUrl: string }
 * Response: { data: ExtractReceiptResponse }
 */
router.post('/extract-receipt', requireAuth, async (req, res) => {
  try {
    const parsed = extractReceiptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    // Get a download URL for the stored file key
    const downloadUrl = await getDownloadUrl(parsed.data.fileUrl);
    const result = await extractReceiptData(downloadUrl);

    if (result) {
      res.json({ data: result satisfies ExtractReceiptResponse });
    } else {
      // Reducto not configured — return empty result
      const mockResult: ExtractReceiptResponse = {
        date: null,
        vendor: null,
        amount: null,
        poNumber: null,
        confidence: { date: 0, vendor: 0, amount: 0, poNumber: 0 },
      };
      logger.info('OCR receipt extraction skipped (Reducto not configured)');
      res.json({ data: mockResult });
    }
  } catch (error) {
    logger.error({ error }, 'Failed to extract receipt data');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/ocr/extract-invoice
 * Extracts invoice fields (invoiceNumber, invoiceDate, invoiceAmount) via Reducto OCR.
 * If Reducto is not configured, returns zeroed-out mock data.
 *
 * Request body: { fileUrl: string }
 * Response: { data: ExtractInvoiceResponse }
 */
router.post('/extract-invoice', requireAuth, async (req, res) => {
  try {
    const parsed = extractInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const downloadUrl = await getDownloadUrl(parsed.data.fileUrl);
    const result = await extractInvoiceData(downloadUrl);

    if (result) {
      res.json({ data: result satisfies ExtractInvoiceResponse });
    } else {
      const mockResult: ExtractInvoiceResponse = {
        invoiceNumber: null,
        invoiceDate: null,
        invoiceAmount: null,
        confidence: { invoiceNumber: 0, invoiceDate: 0, invoiceAmount: 0 },
      };
      logger.info('OCR invoice extraction skipped (Reducto not configured)');
      res.json({ data: mockResult });
    }
  } catch (error) {
    logger.error({ error }, 'Failed to extract invoice data');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
