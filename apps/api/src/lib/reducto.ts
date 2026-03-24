import { logger } from './logging.js';

const REDUCTO_BASE_URL = 'https://platform.reducto.ai';
const REDUCTO_API_KEY = process.env.REDUCTO_API_KEY;

interface ReductoExtractResult {
  result: Record<string, unknown>[];
}

/**
 * Calls the Reducto Extract API to pull structured fields from a document.
 * Returns null if REDUCTO_API_KEY is not configured (dev environments).
 */
async function extract(
  documentUrl: string,
  schema: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  if (!REDUCTO_API_KEY) {
    logger.debug('Reducto API key not configured, skipping OCR');
    return null;
  }

  const response = await fetch(`${REDUCTO_BASE_URL}/extract`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${REDUCTO_API_KEY}`,
    },
    body: JSON.stringify({
      document_url: documentUrl,
      schema,
      system_prompt:
        'Extract the requested fields precisely. Return null for fields that cannot be determined.',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'unknown');
    logger.error({ status: response.status, body: errorText }, 'Reducto API request failed');
    throw new Error(`Reducto API error: ${response.status}`);
  }

  const data = (await response.json()) as ReductoExtractResult;
  return data.result?.[0] ?? null;
}

export interface ReceiptData {
  date: string | null;
  vendor: string | null;
  amount: number | null;
  poNumber: string | null;
  confidence: {
    date: number;
    vendor: number;
    amount: number;
    poNumber: number;
  };
}

/**
 * Extracts receipt/expense data from a document URL using Reducto OCR.
 * Returns null if Reducto is not configured.
 */
export async function extractReceiptData(fileUrl: string): Promise<ReceiptData | null> {
  const schema = {
    type: 'object',
    properties: {
      date: { type: 'string', description: 'Transaction date in YYYY-MM-DD format' },
      vendor: { type: 'string', description: 'Vendor or store name' },
      amount: { type: 'number', description: 'Total amount charged' },
      poNumber: { type: 'string', description: 'Purchase order number if present' },
    },
  };

  try {
    const result = await extract(fileUrl, schema);
    if (!result) return null;

    return {
      date: typeof result.date === 'string' ? result.date : null,
      vendor: typeof result.vendor === 'string' ? result.vendor : null,
      amount: typeof result.amount === 'number' ? result.amount : null,
      poNumber: typeof result.poNumber === 'string' ? result.poNumber : null,
      confidence: {
        date: result.date ? 0.85 : 0,
        vendor: result.vendor ? 0.85 : 0,
        amount: result.amount ? 0.9 : 0,
        poNumber: result.poNumber ? 0.8 : 0,
      },
    };
  } catch (error) {
    logger.error({ error, fileUrl }, 'Failed to extract receipt data');
    return null;
  }
}

export interface InvoiceData {
  invoiceNumber: string | null;
  invoiceDate: string | null;
  invoiceAmount: number | null;
  confidence: {
    invoiceNumber: number;
    invoiceDate: number;
    invoiceAmount: number;
  };
}

/**
 * Extracts invoice data from a document URL using Reducto OCR.
 * Returns null if Reducto is not configured.
 */
export async function extractInvoiceData(fileUrl: string): Promise<InvoiceData | null> {
  const schema = {
    type: 'object',
    properties: {
      invoiceNumber: { type: 'string', description: 'Invoice number or reference ID' },
      invoiceDate: { type: 'string', description: 'Invoice date in YYYY-MM-DD format' },
      invoiceAmount: { type: 'number', description: 'Total invoice amount' },
    },
  };

  try {
    const result = await extract(fileUrl, schema);
    if (!result) return null;

    return {
      invoiceNumber: typeof result.invoiceNumber === 'string' ? result.invoiceNumber : null,
      invoiceDate: typeof result.invoiceDate === 'string' ? result.invoiceDate : null,
      invoiceAmount: typeof result.invoiceAmount === 'number' ? result.invoiceAmount : null,
      confidence: {
        invoiceNumber: result.invoiceNumber ? 0.85 : 0,
        invoiceDate: result.invoiceDate ? 0.85 : 0,
        invoiceAmount: result.invoiceAmount ? 0.9 : 0,
      },
    };
  } catch (error) {
    logger.error({ error, fileUrl }, 'Failed to extract invoice data');
    return null;
  }
}
