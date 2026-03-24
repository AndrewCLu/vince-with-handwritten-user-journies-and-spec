import { z } from 'zod';

export const EXPENSE_CATEGORIES = ['material', 'rental', 'subcontractor', 'tools_general'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  material: 'Material',
  rental: 'Rental',
  subcontractor: 'Subcontractor',
  tools_general: 'Tools & General',
};

/** API path prefix for each expense category (used by frontend for CRUD routing) */
export const EXPENSE_CATEGORY_API_PATH: Record<ExpenseCategory, string> = {
  material: '/api/material-entries',
  rental: '/api/rental-entries',
  subcontractor: '/api/subcontractor-entries',
  tools_general: '/api/tools-general-entries',
};

/** Whether the category supports linking to committed costs */
export const EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST: Record<ExpenseCategory, boolean> = {
  material: true,
  rental: true,
  subcontractor: true,
  tools_general: false,
};

// --- Expense Category (DB-driven) ---

export interface ExpenseCategoryResponse {
  id: string;
  name: string;
  entryType: string | null;
  isSystem: boolean;
  sortOrder: number;
}

export const createExpenseCategorySchema = z.object({
  name: z.string().min(1).max(100),
});

export type CreateExpenseCategoryRequest = z.infer<typeof createExpenseCategorySchema>;

export const updateExpenseCategorySchema = z.object({
  name: z.string().min(1).max(100).optional(),
  sortOrder: z.number().int().optional(),
});

export type UpdateExpenseCategoryRequest = z.infer<typeof updateExpenseCategorySchema>;

/**
 * Unified expense entry that normalizes all 4 entry types into a single shape.
 * Used by the aggregation endpoint and frontend list views.
 */
export interface UnifiedExpenseEntry {
  id: string;
  category: ExpenseCategory;
  projectId: number | null;
  projectName: string | null;
  projectJobNumber: string | null;
  employeeId: number | null;
  employeeName: string | null;
  employeeFirstName: string | null;
  employeeLastName: string | null;
  /** vendor for Material/Rental/ToolsGeneral, subcontractorName for Subcontractor */
  vendorOrName: string;
  date: string | null;
  amount: number;
  poNumber: string | null;
  description: string | null;
  receiptUrl: string | null;
  committedCostEntryId: string | null;
  isDraft: boolean;
  isSentToAccountsPayable: boolean;
  isApprovedByAccountsPayable: boolean;
  createdAt: string;
  expenseCategoryId: string | null;
  expenseCategoryName: string;
}
