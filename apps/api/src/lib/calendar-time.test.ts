import { describe, expect, it } from 'vitest';
import { parseCalendarDateTime } from './calendar-time.js';

describe('parseCalendarDateTime', () => {
  it('parses timezone-aware strings directly', () => {
    const parsed = parseCalendarDateTime('2026-03-11T09:00:00Z');

    expect(parsed?.toISOString()).toBe('2026-03-11T09:00:00.000Z');
  });

  it('treats timezone-naive winter times as Eastern (EST)', () => {
    const parsed = parseCalendarDateTime('2026-01-15T09:00:00');

    expect(parsed?.toISOString()).toBe('2026-01-15T14:00:00.000Z');
  });

  it('treats timezone-naive summer times as Eastern (EDT)', () => {
    const parsed = parseCalendarDateTime('2026-07-15T09:00:00');

    expect(parsed?.toISOString()).toBe('2026-07-15T13:00:00.000Z');
  });

  it('returns null for invalid input', () => {
    const parsed = parseCalendarDateTime('not-a-date');

    expect(parsed).toBeNull();
  });
});
