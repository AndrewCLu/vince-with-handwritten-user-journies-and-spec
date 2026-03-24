'use client';

import { cn } from '@/lib/utils';
import { useId } from 'react';

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  /** Use compact size for table cells */
  size?: 'sm' | 'md';
}

export function Checkbox({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
  id: externalId,
  size = 'md',
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = externalId || generatedId;

  const sizeClass = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  if (!label) {
    return (
      <input
        type="checkbox"
        id={inputId}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className={cn(
          sizeClass,
          'rounded border-border text-primary focus:ring-primary/30 cursor-pointer',
          'disabled:cursor-not-allowed disabled:opacity-60',
          className,
        )}
      />
    );
  }

  return (
    <label
      htmlFor={inputId}
      className={cn(
        'flex items-start gap-3',
        !disabled && 'cursor-pointer',
        disabled && 'opacity-60 cursor-not-allowed',
        className,
      )}
    >
      <input
        type="checkbox"
        id={inputId}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className={cn(
          sizeClass,
          'mt-0.5 rounded border-border text-primary focus:ring-primary/30 cursor-pointer shrink-0',
          'disabled:cursor-not-allowed',
        )}
      />
      <div>
        <span className="text-sm font-medium text-text-primary">{label}</span>
        {description && <p className="text-xs text-text-secondary">{description}</p>}
      </div>
    </label>
  );
}
