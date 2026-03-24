const EASTERN_TIME_ZONE = 'America/New_York';

const ISO_WITH_TIMEZONE_RE = /(Z|[+-]\d{2}:\d{2})$/;
const ISO_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

/**
 * Converts a calendar datetime string to a UTC Date.
 *
 * Inputs with an explicit timezone offset (e.g. `Z`, `-05:00`) are parsed directly.
 * Inputs without an explicit timezone are interpreted as Eastern time to match
 * the calendar product requirement.
 */
export function parseCalendarDateTime(input: string): Date | null {
  if (ISO_WITH_TIMEZONE_RE.test(input)) {
    const parsed = new Date(input);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const match = input.match(ISO_LOCAL_RE);
  if (!match) {
    const parsed = new Date(input);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const [, yearRaw, monthRaw, dayRaw, hourRaw, minuteRaw, secondRaw, milliRaw] = match;
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const day = Number(dayRaw);
  const hour = Number(hourRaw);
  const minute = Number(minuteRaw);
  const second = Number(secondRaw ?? '0');
  const millisecond = Number((milliRaw ?? '0').padEnd(3, '0'));

  // Start with a UTC guess, then refine with timezone offset for the target zone.
  let utcMillis = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  for (let i = 0; i < 3; i += 1) {
    const candidate = new Date(utcMillis);
    const offsetMillis = getTimeZoneOffsetMillis(candidate, EASTERN_TIME_ZONE);
    const refined =
      Date.UTC(year, month - 1, day, hour, minute, second, millisecond) - offsetMillis;
    if (refined === utcMillis) break;
    utcMillis = refined;
  }

  return new Date(utcMillis);
}

function getTimeZoneOffsetMillis(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const year = Number(getPartValue(parts, 'year'));
  const month = Number(getPartValue(parts, 'month'));
  const day = Number(getPartValue(parts, 'day'));
  const hour = Number(getPartValue(parts, 'hour'));
  const minute = Number(getPartValue(parts, 'minute'));
  const second = Number(getPartValue(parts, 'second'));

  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  return asUtc - date.getTime();
}

function getPartValue(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): string {
  return parts.find((part) => part.type === type)?.value ?? '0';
}
