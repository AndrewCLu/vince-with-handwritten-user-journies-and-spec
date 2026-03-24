import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { logger } from './logging.js';

const bucket = process.env.STORAGE_BUCKET || 'spectra-storage';

const s3 = new S3Client({
  region: process.env.STORAGE_REGION || 'us-east-1',
  endpoint: process.env.STORAGE_BASE_URL || 'http://localhost:9002',
  credentials: {
    accessKeyId: process.env.STORAGE_ACCESS_KEY || 'minioadmin',
    secretAccessKey: process.env.STORAGE_SECRET_KEY || 'minioadmin',
  },
  forcePathStyle: true, // Required for MinIO and Railway S3
});

const CONTENT_TYPE_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function getContentType(key: string): string {
  const ext = key.substring(key.lastIndexOf('.')).toLowerCase();
  return CONTENT_TYPE_MAP[ext] || 'application/octet-stream';
}

/**
 * Generates a pre-signed upload URL for file storage (15-min expiry).
 * Returns both the upload URL (for PUT) and the permanent file key for database storage.
 */
export async function getUploadUrl(
  key: string,
  contentType?: string,
): Promise<{ uploadUrl: string; fileUrl: string }> {
  logger.debug({ key }, 'Generating upload URL');

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType || getContentType(key),
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 900 });

  return { uploadUrl, fileUrl: key };
}

/**
 * Generates a pre-signed download URL for file retrieval (1-hour expiry).
 */
export async function getDownloadUrl(key: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  return getSignedUrl(s3, command, { expiresIn: 3600 });
}

/**
 * Downloads a file from storage and returns its contents as a Buffer.
 */
export async function getFileBuffer(key: string): Promise<Buffer> {
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  const response = await s3.send(command);
  const stream = response.Body;
  if (!stream) throw new Error(`Empty response body for key: ${key}`);

  // Convert readable stream to Buffer
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * Uploads a base64-encoded file directly and returns the storage key.
 */
export async function uploadBase64File(base64Data: string, key: string): Promise<string> {
  logger.debug({ key }, 'Uploading base64 file');

  // Strip data URL prefix (e.g., "data:image/png;base64,") if present
  const raw = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buffer = Buffer.from(raw, 'base64');
  const contentType = getContentType(key);

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: buffer,
    ContentType: contentType,
  });

  await s3.send(command);

  return key;
}
