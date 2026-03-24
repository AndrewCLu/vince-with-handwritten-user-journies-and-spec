import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, decimals?: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    ...(decimals != null && {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }),
  }).format(amount);
}

export function formatDate(dateString: string | null): string {
  if (!dateString) return '-';
  // Always extract the date portion and parse as local noon to avoid
  // UTC midnight shifting the displayed date in Western timezones.
  const datePart = dateString.slice(0, 10);
  const date = new Date(datePart + 'T12:00:00');
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(dateString: string | null): string {
  if (!dateString) return '-';
  return new Date(dateString).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Formats a single-line address into multi-line display.
 * Splits on the last comma that separates street from city/state/zip.
 * Returns an array of lines.
 */
export function formatAddressLines(address: string): string[] {
  if (!address) return [];
  const parts = address.split(',').map((p) => p.trim());
  if (parts.length <= 1) return [address];
  if (parts.length === 2) return parts;
  // Street is everything except the last two parts, city/state/zip is last two parts
  const street = parts.slice(0, -2).join(', ');
  const cityStateZip = parts.slice(-2).join(', ');
  return [street, cityStateZip];
}
