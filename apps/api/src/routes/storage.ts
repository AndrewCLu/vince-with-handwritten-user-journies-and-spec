import { Router } from 'express';
import { logger } from '../lib/logging.js';
import { requireAuth } from '../middleware/auth.js';
import { getUploadUrl, getDownloadUrl } from '../lib/storage.js';
import {
  requestUploadUrlSchema,
  requestDownloadUrlSchema,
  type UploadUrlResponse,
  type DownloadUrlResponse,
} from '@spectra/shared';

const router = Router();

/**
 * POST /api/storage/upload-url
 * Returns a pre-signed upload URL for direct file upload to S3-compatible storage.
 *
 * Request body: { key: string, contentType: string }
 * Response: { data: { uploadUrl: string, fileUrl: string } }
 */
router.post('/upload-url', requireAuth, async (req, res) => {
  try {
    const parsed = requestUploadUrlSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const { key, contentType } = parsed.data;
    const result: UploadUrlResponse = await getUploadUrl(key, contentType);

    res.json({ data: result });
  } catch (error) {
    logger.error({ error }, 'Failed to generate upload URL');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/storage/download-url
 * Returns a pre-signed download URL for a stored file.
 *
 * Request body: { key: string }
 * Response: { data: { downloadUrl: string } }
 */
router.post('/download-url', requireAuth, async (req, res) => {
  try {
    const parsed = requestDownloadUrlSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const downloadUrl = await getDownloadUrl(parsed.data.key);
    const result: DownloadUrlResponse = { downloadUrl };

    res.json({ data: result });
  } catch (error) {
    logger.error({ error }, 'Failed to generate download URL');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
