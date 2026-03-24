'use client';

import { cn } from '@/lib/utils';

interface DateInputProps {
  label?: string;
  error?: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
  name?: string;
  id?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
}

/**
 * Mobile-friendly date input that uses the native date picker.
 * Values are YYYY-MM-DD (ISO) format.
 */
export function DateInput({
  label,
  error,
  value,
  onChange,
  onBlur,
  onFocus,
  name,
  id,
  min,
  max,
  disabled,
  required,
  className,
}: DateInputProps) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <input
        id={inputId}
        type="date"
        name={name}
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        required={required}
        onChange={onChange}
        onBlur={onBlur}
        onFocus={onFocus}
        className={cn(
          'w-full rounded-lg border border-border bg-white px-3 py-2.5 text-base text-text-primary transition-colors',
          'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
          'disabled:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60',
          error && 'border-danger focus:ring-danger/30 focus:border-danger',
          className,
        )}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
