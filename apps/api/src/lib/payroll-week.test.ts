import { describe, expect, it } from 'vitest';
import {
  getMostRecentSunday,
  getWeekEndingSunday,
  resolveAutoPayrollWeekEndingDate,
} from './payroll-week.js';

describe('payroll-week helpers', () => {
  it('returns week-ending Sunday for a weekday', () => {
    const monday = new Date('2026-02-02T00:00:00.000Z');
    const sunday = getWeekEndingSunday(monday);
    expect(sunday.toISOString()).toBe('2026-02-08T00:00:00.000Z');
  });

  it('returns same date when already Sunday', () => {
    const sunday = new Date('2026-02-08T00:00:00.000Z');
    expect(getWeekEndingSunday(sunday).toISOString()).toBe('2026-02-08T00:00:00.000Z');
  });

  it('returns most recent Sunday for a weekday date', () => {
    const monday = new Date('2026-03-02T15:41:32.673Z');
    expect(getMostRecentSunday(monday).toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });

  it('prefers next sequential week when a previous run exists', () => {
    const resolved = resolveAutoPayrollWeekEndingDate({
      lastRunWeekEndingDate: new Date('2026-02-08T00:00:00.000Z'),
      oldestPipelineEntryDate: new Date('2026-02-02T00:00:00.000Z'),
      now: new Date('2026-03-02T15:41:32.673Z'),
    });
    expect(resolved.toISOString()).toBe('2026-02-15T00:00:00.000Z');
  });

  it('uses oldest payroll pipeline entry week for the first run', () => {
    const resolved = resolveAutoPayrollWeekEndingDate({
      lastRunWeekEndingDate: null,
      oldestPipelineEntryDate: new Date('2026-02-02T00:00:00.000Z'),
      now: new Date('2026-03-02T15:41:32.673Z'),
    });
    expect(resolved.toISOString()).toBe('2026-02-08T00:00:00.000Z');
  });

  it('falls back to most recent Sunday when no prior run and no pipeline entries', () => {
    const resolved = resolveAutoPayrollWeekEndingDate({
      lastRunWeekEndingDate: null,
      oldestPipelineEntryDate: null,
      now: new Date('2026-03-02T15:41:32.673Z'),
    });
    expect(resolved.toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });
});
