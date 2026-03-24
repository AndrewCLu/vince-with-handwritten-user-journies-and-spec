'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';

interface CurrencyInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> {
  label?: string;
  error?: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Number of decimal places (default: 2) */
  decimalPlaces?: number;
}

function sanitizeCurrencyInput(value: string, maxDecimals: number = 2): string {
  const cleaned = value.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';

  const [rawIntegerPart, ...rawDecimalParts] = cleaned.split('.');
  const integerPart = rawIntegerPart.replace(/^0+(?=\d)/, '') || '0';

  if (rawDecimalParts.length === 0) {
    return rawIntegerPart === '' ? '' : integerPart;
  }

  const decimalPart = rawDecimalParts.join('').slice(0, maxDecimals);
  if (decimalPart.length === 0) {
    return `${integerPart}.`;
  }

  return `${integerPart}.${decimalPart}`;
}

function formatCurrencyValue(value: number, decimals: number = 2): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function CurrencyInput({
  value,
  onValueChange,
  onBlur,
  onFocus,
  decimalPlaces = 2,
  ...props
}: CurrencyInputProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (isFocused) {
      setDisplayValue(value);
      return;
    }

    if (!value) {
      setDisplayValue('');
      return;
    }

    const parsed = Number.parseFloat(value);
    setDisplayValue(Number.isFinite(parsed) ? formatCurrencyValue(parsed, decimalPlaces) : value);
  }, [value, isFocused, decimalPlaces]);

  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      value={displayValue}
      onFocus={(event) => {
        setIsFocused(true);
        setDisplayValue(sanitizeCurrencyInput(value || displayValue, decimalPlaces));
        onFocus?.(event);
      }}
      onChange={(event) => {
        const nextValue = sanitizeCurrencyInput(event.target.value, decimalPlaces);
        setDisplayValue(nextValue);
        onValueChange(nextValue);
      }}
      onBlur={(event) => {
        setIsFocused(false);
        const rawValue = sanitizeCurrencyInput(event.currentTarget.value, decimalPlaces);

        if (!rawValue) {
          onValueChange('');
          setDisplayValue('');
          onBlur?.(event);
          return;
        }

        const parsed = Number.parseFloat(rawValue);
        if (Number.isFinite(parsed)) {
          const normalizedValue = parsed.toFixed(decimalPlaces);
          onValueChange(normalizedValue);
          setDisplayValue(formatCurrencyValue(parsed, decimalPlaces));
        } else {
          onValueChange('');
          setDisplayValue('');
        }

        onBlur?.(event);
      }}
    />
  );
}
