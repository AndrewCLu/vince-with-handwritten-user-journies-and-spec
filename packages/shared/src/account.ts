import { z } from 'zod';

// ─── Constants ───────────────────────────────────────────────────────────────

export const LOGIN_LOCKOUT_THRESHOLD = 5;
export const LOGIN_LOCKOUT_DURATION_MINUTES = 15;
export const PASSWORD_RESET_RATE_LIMIT = 3; // max requests per hour
export const EMAIL_CHANGE_TOKEN_EXPIRY_HOURS = 24;

export const EMAIL_DIGEST_FREQUENCIES = ['immediately', 'daily', 'weekly', 'never'] as const;
export type EmailDigestFrequency = (typeof EMAIL_DIGEST_FREQUENCIES)[number];

// ─── Password Validation ─────────────────────────────────────────────────────

export const PASSWORD_MIN_LENGTH = 8;

export const passwordRequirementsSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

/**
 * Calculates password strength based on complexity criteria.
 * - weak: meets fewer than 3 criteria
 * - medium: meets 3 criteria
 * - strong: meets all 4 criteria
 */
export function passwordStrength(password: string): 'weak' | 'medium' | 'strong' {
  let score = 0;
  if (password.length >= PASSWORD_MIN_LENGTH) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (score <= 2) return 'weak';
  if (score === 3) return 'medium';
  return 'strong';
}

// ─── Profile ─────────────────────────────────────────────────────────────────

export interface MyAccountProfileResponse {
  // User fields (editable)
  userId: string;
  name: string;
  email: string;
  image: string | null;
  phoneNumber: string | null;
  lastLoginAt: string | null;
  pendingEmail: string | null;
  emailDigestFrequency: EmailDigestFrequency;
  emailDigestTime: string;

  // Employee fields (read-only)
  employeeId: number | null;
  employeeNumber: string | null;
  homeBase: string | null;
  payClassification: string | null;
  benefits: string | null;
  department: string | null;
  supervisor: string | null;
  permissions: string[];
  isActive: boolean;
  isWorkspaceOwner: boolean;
  isSupervisor: boolean;

  // PTO balances
  ptoVacationHours: number | null;
  ptoHolidayHours: number | null;
  ptoSickHours: number | null;
  ptoPersonalHours: number | null;
  ptoVacationDays: number | null;
  ptoHolidayDays: number | null;
  ptoSickDays: number | null;
  ptoPersonalDays: number | null;
}

export const updateProfileSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255).optional(),
  phoneNumber: z.string().max(50).nullable().optional(),
  image: z.string().max(1000).nullable().optional(),
});

export type UpdateProfileRequest = z.infer<typeof updateProfileSchema>;

// ─── Password Change ─────────────────────────────────────────────────────────

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordRequirementsSchema,
    confirmNewPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'Passwords do not match',
    path: ['confirmNewPassword'],
  });

export type ChangePasswordRequest = z.infer<typeof changePasswordSchema>;

// ─── Email Change ────────────────────────────────────────────────────────────

export const changeEmailSchema = z.object({
  newEmail: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type ChangeEmailRequest = z.infer<typeof changeEmailSchema>;

export const verifyEmailChangeSchema = z.object({
  token: z.string().min(1, 'Token is required'),
});

export type VerifyEmailChangeRequest = z.infer<typeof verifyEmailChangeSchema>;

// ─── Session Management ──────────────────────────────────────────────────────

export interface SessionInfo {
  id: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  browser: string;
  os: string;
  ipAddress: string | null;
  lastActive: string;
  createdAt: string;
  isCurrent: boolean;
  rememberMe: boolean;
}

export interface SessionListResponse {
  sessions: SessionInfo[];
}

export const terminateAllSessionsSchema = z.object({
  password: z.string().min(1, 'Password is required to terminate all sessions'),
});

export type TerminateAllSessionsRequest = z.infer<typeof terminateAllSessionsSchema>;

// ─── Notification Preferences ────────────────────────────────────────────────

export const EMAIL_DIGEST_TIMES = [
  '00:00',
  '01:00',
  '02:00',
  '03:00',
  '04:00',
  '05:00',
  '06:00',
  '07:00',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
  '23:00',
] as const;
export type EmailDigestTime = (typeof EMAIL_DIGEST_TIMES)[number];

export const EMAIL_DIGEST_TIME_LABELS: Record<EmailDigestTime, string> = {
  '00:00': '12:00 AM',
  '01:00': '1:00 AM',
  '02:00': '2:00 AM',
  '03:00': '3:00 AM',
  '04:00': '4:00 AM',
  '05:00': '5:00 AM',
  '06:00': '6:00 AM',
  '07:00': '7:00 AM',
  '08:00': '8:00 AM',
  '09:00': '9:00 AM',
  '10:00': '10:00 AM',
  '11:00': '11:00 AM',
  '12:00': '12:00 PM',
  '13:00': '1:00 PM',
  '14:00': '2:00 PM',
  '15:00': '3:00 PM',
  '16:00': '4:00 PM',
  '17:00': '5:00 PM',
  '18:00': '6:00 PM',
  '19:00': '7:00 PM',
  '20:00': '8:00 PM',
  '21:00': '9:00 PM',
  '22:00': '10:00 PM',
  '23:00': '11:00 PM',
};

export interface NotificationPreferencesResponse {
  emailDigestFrequency: EmailDigestFrequency;
  emailDigestTime: string;
}

export const updateNotificationPreferencesSchema = z.object({
  emailDigestFrequency: z.enum(EMAIL_DIGEST_FREQUENCIES),
  emailDigestTime: z
    .string()
    .regex(/^\d{2}:00$/, 'Must be a valid hour (e.g. 08:00)')
    .optional(),
});

export type UpdateNotificationPreferencesRequest = z.infer<
  typeof updateNotificationPreferencesSchema
>;

// ─── Timesheet Summary ──────────────────────────────────────────────────────

export interface TimesheetSummaryEntry {
  id: string;
  weekStartDate: string;
  status: string;
  totalHours: number;
  createdAt: string;
}

export interface TimesheetSummaryResponse {
  timesheets: TimesheetSummaryEntry[];
}
