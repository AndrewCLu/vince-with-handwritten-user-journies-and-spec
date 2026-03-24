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
}

export function Checkbox({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
  id: externalId,
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = externalId || generatedId;

  if (!label) {
    return (
      <input
        type="checkbox"
        id={inputId}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className={cn(
          'h-5 w-5 rounded border-border text-primary focus:ring-primary/30 cursor-pointer',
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
        'flex items-center gap-3 min-h-[44px]',
        !disabled && 'cursor-pointer active:bg-sidebar/50',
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
          'h-5 w-5 rounded border-border text-primary focus:ring-primary/30 cursor-pointer shrink-0',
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
