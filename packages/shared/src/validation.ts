const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export const MAX_TIME_ENTRY_HOURS = 24;
export const MAX_EXPENSE_VENDOR_LENGTH = 200;

/**
 * Validates a calendar date in YYYY-MM-DD format.
 * This rejects impossible dates (e.g. 2026-02-30) and malformed input.
 */
export function isValidIsoDateString(value: string): boolean {
  const match = ISO_DATE_REGEX.exec(value);
  if (!match) {
    return false;
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}
