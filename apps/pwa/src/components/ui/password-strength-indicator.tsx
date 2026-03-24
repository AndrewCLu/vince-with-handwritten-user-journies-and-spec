'use client';

import { passwordStrength, PASSWORD_MIN_LENGTH } from '@spectra/shared';
import { cn } from '@/lib/utils';

interface PasswordStrengthIndicatorProps {
  password: string;
}

export function PasswordStrengthIndicator({ password }: PasswordStrengthIndicatorProps) {
  if (!password) return null;

  const strength = passwordStrength(password);
  const hasLength = password.length >= PASSWORD_MIN_LENGTH;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  const barColor =
    strength === 'strong' ? 'bg-success' : strength === 'medium' ? 'bg-warning' : 'bg-danger';

  const barWidth = strength === 'strong' ? 'w-full' : strength === 'medium' ? 'w-2/3' : 'w-1/3';

  const label = strength === 'strong' ? 'Strong' : strength === 'medium' ? 'Medium' : 'Weak';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 rounded-full bg-border">
          <div
            className={cn('h-1.5 rounded-full transition-all duration-300', barColor, barWidth)}
          />
        </div>
        <span
          className={cn(
            'text-xs font-medium',
            strength === 'strong'
              ? 'text-success'
              : strength === 'medium'
                ? 'text-warning'
                : 'text-danger',
          )}
        >
          {label}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <span className={hasLength ? 'text-success' : 'text-text-secondary'}>
          {hasLength ? '\u2713' : '\u2022'} {PASSWORD_MIN_LENGTH}+ characters
        </span>
        <span className={hasUpper ? 'text-success' : 'text-text-secondary'}>
          {hasUpper ? '\u2713' : '\u2022'} Uppercase
        </span>
        <span className={hasLower ? 'text-success' : 'text-text-secondary'}>
          {hasLower ? '\u2713' : '\u2022'} Lowercase
        </span>
        <span className={hasNumber ? 'text-success' : 'text-text-secondary'}>
          {hasNumber ? '\u2713' : '\u2022'} Number
        </span>
      </div>
    </div>
  );
}
