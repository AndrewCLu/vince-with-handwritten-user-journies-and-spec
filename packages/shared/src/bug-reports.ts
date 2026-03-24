import { z } from 'zod';

const navigationEntrySchema = z.object({
  path: z.string(),
  timestamp: z.string(),
});

const apiCallEntrySchema = z.object({
  method: z.string(),
  url: z.string(),
  status: z.number().nullable(),
  durationMs: z.number().nullable(),
  timestamp: z.string(),
});

const consoleErrorEntrySchema = z.object({
  message: z.string(),
  stack: z.string().nullable().optional(),
  timestamp: z.string(),
});

export const createBugReportSchema = z.object({
  description: z.string().min(1, 'Description is required').max(5000),
  currentPage: z.string(),
  environment: z.enum(['development', 'staging', 'production']),
  appSource: z.enum(['web', 'pwa']),
  screenshotUrls: z.array(z.string()).default([]),
  navigationHistory: z.array(navigationEntrySchema).default([]),
  apiCallHistory: z.array(apiCallEntrySchema).default([]),
  consoleErrors: z.array(consoleErrorEntrySchema).default([]),
  userAgent: z.string(),
  windowWidth: z.number(),
  windowHeight: z.number(),
});

export type CreateBugReportRequest = z.infer<typeof createBugReportSchema>;

export interface BugReportResponse {
  id: string;
  description: string;
  currentPage: string;
  environment: string;
  appSource: string;
  screenshotUrls: string[];
  reporterName: string;
  reporterEmail: string;
  createdAt: string;
}
