'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

type NumericInputMode = 'hours' | 'integer' | 'decimal' | 'currency';

interface NumericInputProps {
  value: string | number;
  onChange: (value: string) => void;
  mode?: NumericInputMode;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  disabled?: boolean;
  label?: string;
  error?: string;
  className?: string;
  /** Number of decimal places for currency mode (default: 2) */
  decimalPlaces?: number;
}

function makeCurrencyFormatter(decimals: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

const currencyFormatter = makeCurrencyFormatter(2);

function sanitize(raw: string, mode: NumericInputMode, currencyDecimals: number = 2): string {
  if (mode === 'integer') {
    return raw.replace(/[^0-9]/g, '');
  }

  // Allow digits and one decimal point
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';

  const [intPart, ...decParts] = cleaned.split('.');
  const normalizedInt = intPart.replace(/^0+(?=\d)/, '') || '0';

  if (decParts.length === 0) return intPart === '' ? '' : normalizedInt;

  const maxDecimals = mode === 'currency' ? currencyDecimals : 4;
  const decPart = decParts.join('').slice(0, maxDecimals);
  return decPart.length === 0 ? `${normalizedInt}.` : `${normalizedInt}.${decPart}`;
}

function clamp(value: string, min?: number, max?: number): string {
  if (!value) return value;
  const n = Number.parseFloat(value);
  if (!Number.isFinite(n)) return value;
  if (min !== undefined && n < min) return String(min);
  if (max !== undefined && n > max) return String(max);
  return value;
}

export function NumericInput({
  value,
  onChange,
  mode = 'decimal',
  min,
  max,
  step,
  placeholder,
  disabled = false,
  label,
  error,
  className,
  decimalPlaces = 2,
}: NumericInputProps) {
  const [displayValue, setDisplayValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  const rawValue = typeof value === 'number' ? (value === 0 ? '' : String(value)) : value;

  useEffect(() => {
    if (isFocused) return;

    if (mode === 'currency' && rawValue) {
      const parsed = Number.parseFloat(rawValue);
      if (Number.isFinite(parsed)) {
        const formatter =
          decimalPlaces === 2 ? currencyFormatter : makeCurrencyFormatter(decimalPlaces);
        setDisplayValue(formatter.format(parsed));
        return;
      }
    }

    setDisplayValue(rawValue);
  }, [rawValue, isFocused, mode, decimalPlaces]);

  function handleFocus() {
    setIsFocused(true);
    // Show raw editable value on focus
    setDisplayValue(rawValue);
  }

  function handleBlur() {
    setIsFocused(false);
    let final = sanitize(displayValue, mode, decimalPlaces);
    final = clamp(final, min, max);

    if (mode === 'currency' && final) {
      const parsed = Number.parseFloat(final);
      if (Number.isFinite(parsed)) {
        final = parsed.toFixed(decimalPlaces);
      }
    }

    if (mode === 'hours' && final) {
      const parsed = Number.parseFloat(final);
      if (Number.isFinite(parsed)) {
        final = parsed % 1 === 0 ? String(parsed) : String(parsed);
      }
    }

    onChange(final);
    if (mode === 'currency' && final) {
      const parsed = Number.parseFloat(final);
      if (Number.isFinite(parsed)) {
        const formatter =
          decimalPlaces === 2 ? currencyFormatter : makeCurrencyFormatter(decimalPlaces);
        setDisplayValue(formatter.format(parsed));
      }
    } else {
      setDisplayValue(final);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const next = sanitize(e.target.value, mode, decimalPlaces);
    setDisplayValue(next);
    onChange(next);
  }

  const inputId = label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <input
        id={inputId}
        type="text"
        inputMode={mode === 'integer' ? 'numeric' : 'decimal'}
        value={isFocused ? displayValue : displayValue || ''}
        placeholder={placeholder ?? (mode === 'currency' ? '$0.00' : '0')}
        disabled={disabled}
        step={step}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn(
          'w-full rounded-lg border border-border bg-white px-3 py-2.5 text-base text-text-primary placeholder:text-text-secondary/60 transition-colors',
          'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
          'disabled:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60',
          '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
          error && 'border-danger focus:ring-danger/30 focus:border-danger',
          className,
        )}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
