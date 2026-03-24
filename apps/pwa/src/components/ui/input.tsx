'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

type SupportedInputType = React.HTMLInputTypeAttribute | 'currency';

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  error?: string;
  type?: SupportedInputType;
  /** Number of decimal places for currency inputs (default: 2) */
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

function sanitizeCurrencyInput(value: string, maxDecimals: number = 2): string {
  const cleanedValue = value.replace(/[^0-9.]/g, '');
  if (!cleanedValue) return '';

  const [integerPartRaw, ...decimalParts] = cleanedValue.split('.');
  const integerPart = integerPartRaw.replace(/^0+(?=\d)/, '');
  const decimalPart = decimalParts.join('').slice(0, maxDecimals);
  const hasDecimal = cleanedValue.includes('.');
  const normalizedInteger = integerPart || (hasDecimal ? '0' : '');

  if (hasDecimal) {
    return `${normalizedInteger || '0'}.${decimalPart}`;
  }

  return normalizedInteger || '0';
}

function formatCurrencyInput(value: string | undefined, decimals: number = 2): string {
  if (!value) return '';

  const amount = Number.parseFloat(value);
  if (Number.isNaN(amount)) return '';

  const formatter = decimals === 2 ? currencyFormatter : makeCurrencyFormatter(decimals);
  return formatter.format(amount);
}

function normalizeInputValue(value: InputProps['value']): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) return value.join(',');
  return String(value);
}

export function Input({
  label,
  error,
  className,
  id,
  type,
  onChange,
  onFocus,
  onBlur,
  value,
  inputMode,
  decimalPlaces = 2,
  ...props
}: InputProps) {
  const [isCurrencyFocused, setIsCurrencyFocused] = useState(false);
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  const isCurrencyInput = type === 'currency';
  const normalizedValue = normalizeInputValue(value);
  const displayValue =
    isCurrencyInput && !isCurrencyFocused
      ? formatCurrencyInput(normalizedValue, decimalPlaces)
      : normalizedValue;

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (!isCurrencyInput) {
      onChange?.(event);
      return;
    }

    const sanitizedValue = sanitizeCurrencyInput(event.target.value, decimalPlaces);
    const syntheticEvent = {
      ...event,
      target: {
        ...event.target,
        value: sanitizedValue,
      },
      currentTarget: {
        ...event.currentTarget,
        value: sanitizedValue,
      },
    } as React.ChangeEvent<HTMLInputElement>;

    onChange?.(syntheticEvent);
  }

  function handleFocus(event: React.FocusEvent<HTMLInputElement>) {
    if (isCurrencyInput) {
      setIsCurrencyFocused(true);
    }
    onFocus?.(event);
  }

  function handleBlur(event: React.FocusEvent<HTMLInputElement>) {
    if (isCurrencyInput) {
      setIsCurrencyFocused(false);
    }
    onBlur?.(event);
  }

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <input
        id={inputId}
        type={isCurrencyInput ? 'text' : type}
        value={displayValue}
        inputMode={isCurrencyInput ? inputMode || 'decimal' : inputMode}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn(
          'w-full rounded-lg border border-border bg-white px-3 py-2.5 text-base text-text-primary placeholder:text-text-secondary/60 transition-colors',
          'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
          'disabled:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60',
          error && 'border-danger focus:ring-danger/30 focus:border-danger',
          className,
        )}
        {...props}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
