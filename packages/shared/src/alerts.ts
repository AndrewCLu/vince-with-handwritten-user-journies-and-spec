import { z } from 'zod';

export const AlertType = {
  VENDOR_INVOICE_DUE: 'VENDOR_INVOICE_DUE',
  NEW_CUSTOMER_CREATED: 'NEW_CUSTOMER_CREATED',
  NEW_PROJECT_CREATED: 'NEW_PROJECT_CREATED',
  TIME_ENTRY_APPROVAL_REQUIRED: 'TIME_ENTRY_APPROVAL_REQUIRED',
  EXPENSE_ENTRY_APPROVAL_REQUIRED: 'EXPENSE_ENTRY_APPROVAL_REQUIRED',
  REMINDER_DUE: 'REMINDER_DUE',
  PENCIL_COPY_DUE: 'PENCIL_COPY_DUE',
  FINAL_INVOICE_DUE: 'FINAL_INVOICE_DUE',
  RECURRING_BILLING_REMINDER: 'RECURRING_BILLING_REMINDER',
  PROJECT_COMPLETED: 'PROJECT_COMPLETED',
  NEW_EMPLOYEE_CREATED: 'NEW_EMPLOYEE_CREATED',
  TIME_OFF_REQUEST: 'TIME_OFF_REQUEST',
  TIME_OFF_DECISION: 'TIME_OFF_DECISION',
  TIMESHEET_REJECTED: 'TIMESHEET_REJECTED',
} as const;

export type AlertTypeValue = (typeof AlertType)[keyof typeof AlertType];

/** Folder for filtering alerts in the UI. */
export const AlertFolder = {
  UNREAD: 'unread',
  READ: 'read',
  ARCHIVED: 'archived',
  TRASH: 'trash',
} as const;

export type AlertFolderValue = (typeof AlertFolder)[keyof typeof AlertFolder];

export const createAlertSchema = z.object({
  recipientUserIds: z.array(z.string()).min(1),
  type: z.enum([
    AlertType.VENDOR_INVOICE_DUE,
    AlertType.NEW_CUSTOMER_CREATED,
    AlertType.NEW_PROJECT_CREATED,
    AlertType.TIME_ENTRY_APPROVAL_REQUIRED,
    AlertType.EXPENSE_ENTRY_APPROVAL_REQUIRED,
    AlertType.REMINDER_DUE,
    AlertType.PENCIL_COPY_DUE,
    AlertType.FINAL_INVOICE_DUE,
    AlertType.RECURRING_BILLING_REMINDER,
    AlertType.PROJECT_COMPLETED,
    AlertType.NEW_EMPLOYEE_CREATED,
    AlertType.TIME_OFF_REQUEST,
    AlertType.TIME_OFF_DECISION,
    AlertType.TIMESHEET_REJECTED,
  ]),
  title: z.string().min(1),
  message: z.string().min(1),
  data: z.record(z.unknown()).nullable().optional(),
  linkUrl: z.string().nullable().optional(),
  linkedApprovalId: z.string().nullable().optional(),
  createdByUserId: z.string().nullable().optional(),
});

export type CreateAlertRequest = z.infer<typeof createAlertSchema>;

export interface MarkAllReadResponse {
  updatedCount: number;
}

export interface AlertRecipientResponse {
  id: string;
  alertId: string;
  userId: string;
  readAt: string | null;
}

export interface AlertResponse {
  id: string;
  type: AlertTypeValue;
  title: string;
  message: string;
  data: Record<string, unknown> | null;
  linkUrl: string | null;
  linkedApprovalId: string | null;
  createdByName: string | null;
  createdAt: string;
  readAt: string | null;
  archivedAt: string | null;
  trashedAt: string | null;
}

/** Alert types that appear on the Alerts page. */
export const BILLING_ALERT_TYPES: AlertTypeValue[] = [
  AlertType.VENDOR_INVOICE_DUE,
  AlertType.PENCIL_COPY_DUE,
  AlertType.FINAL_INVOICE_DUE,
  AlertType.RECURRING_BILLING_REMINDER,
  AlertType.PROJECT_COMPLETED,
  AlertType.NEW_CUSTOMER_CREATED,
  AlertType.NEW_PROJECT_CREATED,
  AlertType.NEW_EMPLOYEE_CREATED,
  AlertType.REMINDER_DUE,
  AlertType.TIME_OFF_DECISION,
  AlertType.TIMESHEET_REJECTED,
];

export interface ApprovalCountResponse {
  pendingCount: number;
}

/** Per-user alert preference for opting in/out of alert categories. */
export interface AlertPreferenceResponse {
  alertType: AlertTypeValue;
  enabled: boolean;
}

export const updateAlertPreferenceSchema = z.object({
  alertType: z.enum([
    AlertType.VENDOR_INVOICE_DUE,
    AlertType.NEW_CUSTOMER_CREATED,
    AlertType.NEW_PROJECT_CREATED,
    AlertType.TIME_ENTRY_APPROVAL_REQUIRED,
    AlertType.EXPENSE_ENTRY_APPROVAL_REQUIRED,
    AlertType.REMINDER_DUE,
    AlertType.PENCIL_COPY_DUE,
    AlertType.FINAL_INVOICE_DUE,
    AlertType.RECURRING_BILLING_REMINDER,
    AlertType.PROJECT_COMPLETED,
    AlertType.NEW_EMPLOYEE_CREATED,
    AlertType.TIME_OFF_REQUEST,
    AlertType.TIME_OFF_DECISION,
    AlertType.TIMESHEET_REJECTED,
  ]),
  enabled: z.boolean(),
});

export type UpdateAlertPreferenceRequest = z.infer<typeof updateAlertPreferenceSchema>;

/**
 * Alert types that users can configure in their alert preferences.
 * Excludes approval-related types (TIME_OFF_REQUEST, TIME_ENTRY_APPROVAL_REQUIRED,
 * EXPENSE_ENTRY_APPROVAL_REQUIRED) and legacy types (VENDOR_INVOICE_DUE).
 */
export const CONFIGURABLE_ALERT_TYPES: {
  group: string;
  types: { type: AlertTypeValue; label: string; description: string }[];
}[] = [
  {
    group: 'Billing & AR Alerts',
    types: [
      {
        type: AlertType.PENCIL_COPY_DUE,
        label: 'Pencil Copy Due',
        description: 'Get notified when a pencil copy is due for a recurring billing project.',
      },
      {
        type: AlertType.FINAL_INVOICE_DUE,
        label: 'Monthly Invoice Due',
        description: 'Get notified when a monthly or final invoice is due.',
      },
      {
        type: AlertType.RECURRING_BILLING_REMINDER,
        label: 'Recurring Billing Reminder',
        description: 'Get notified about recurring billing reminders.',
      },
      {
        type: AlertType.PROJECT_COMPLETED,
        label: 'Project Completed',
        description: 'Get notified when a project is sent to billing.',
      },
    ],
  },
  {
    group: 'Project & Team Alerts',
    types: [
      {
        type: AlertType.NEW_CUSTOMER_CREATED,
        label: 'New Customer Created',
        description: 'Get notified when a new customer is created by another user.',
      },
      {
        type: AlertType.NEW_PROJECT_CREATED,
        label: 'New Project Created',
        description: 'Get notified when a new project is created by another user.',
      },
      {
        type: AlertType.NEW_EMPLOYEE_CREATED,
        label: 'New Employee Created',
        description: 'Get notified when a new employee is created by another user.',
      },
    ],
  },
  {
    group: 'Personal Alerts',
    types: [
      {
        type: AlertType.REMINDER_DUE,
        label: 'Reminder Due',
        description: 'Get notified when a project reminder is due.',
      },
      {
        type: AlertType.TIME_OFF_DECISION,
        label: 'Time Off Decision',
        description: 'Get notified when your time-off request is approved or denied.',
      },
      {
        type: AlertType.TIMESHEET_REJECTED,
        label: 'Timesheet Sent Back',
        description: 'Get notified when your timesheet is sent back for corrections.',
      },
    ],
  },
];
