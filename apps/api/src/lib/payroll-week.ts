/**
 * Returns the week-ending Sunday (UTC) for a given date.
 */
export function getWeekEndingSunday(date: Date): Date {
  const weekEndingDate = new Date(date);
  const dayOfWeek = weekEndingDate.getUTCDay(); // 0 = Sunday
  const daysUntilSunday = (7 - dayOfWeek) % 7;
  weekEndingDate.setUTCDate(weekEndingDate.getUTCDate() + daysUntilSunday);
  weekEndingDate.setUTCHours(0, 0, 0, 0);
  return weekEndingDate;
}

/**
 * Returns the most recent Sunday (UTC) based on the provided date.
 */
export function getMostRecentSunday(now: Date): Date {
  const utcDay = now.getUTCDay(); // 0 = Sunday
  const daysBack = utcDay === 0 ? 0 : utcDay;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysBack));
}

/**
 * Resolves which week-ending Sunday should be used for an auto-run payroll operation.
 *
 * Priority:
 * 1) Next sequential week after the most recent payroll run.
 * 2) Week of the oldest time entry already in the payroll pipeline.
 * 3) Most recent Sunday from current date.
 */
export function resolveAutoPayrollWeekEndingDate(args: {
  lastRunWeekEndingDate: Date | null;
  oldestPipelineEntryDate: Date | null;
  now?: Date;
}): Date {
  const { lastRunWeekEndingDate, oldestPipelineEntryDate, now = new Date() } = args;

  if (lastRunWeekEndingDate) {
    const weekEndingDate = new Date(lastRunWeekEndingDate);
    weekEndingDate.setUTCDate(weekEndingDate.getUTCDate() + 7);
    weekEndingDate.setUTCHours(0, 0, 0, 0);
    return weekEndingDate;
  }

  if (oldestPipelineEntryDate) {
    return getWeekEndingSunday(oldestPipelineEntryDate);
  }

  return getMostRecentSunday(now);
}
