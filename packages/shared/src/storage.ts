import { z } from 'zod';

export const requestUploadUrlSchema = z.object({
  key: z.string().min(1),
  contentType: z.string().min(1),
});

export type RequestUploadUrlRequest = z.infer<typeof requestUploadUrlSchema>;

export interface UploadUrlResponse {
  uploadUrl: string;
  fileUrl: string;
}

export const requestDownloadUrlSchema = z.object({
  key: z.string().min(1),
});

export type RequestDownloadUrlRequest = z.infer<typeof requestDownloadUrlSchema>;

export interface DownloadUrlResponse {
  downloadUrl: string;
}
