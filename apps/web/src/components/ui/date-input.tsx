'use client';

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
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
  disabled?: boolean;
  required?: boolean;
  className?: string;
  placeholder?: string;
}

/**
 * Converts YYYY-MM-DD to MM/DD/YYYY for display.
 */
function isoToDisplay(iso: string): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return '';
  return `${match[2]}/${match[3]}/${match[1]}`;
}

/**
 * Converts MM/DD/YYYY to YYYY-MM-DD for the backend.
 */
function displayToIso(display: string): string {
  const digits = display.replace(/\D/g, '');
  if (digits.length !== 8) return '';
  const mm = digits.slice(0, 2);
  const dd = digits.slice(2, 4);
  const yyyy = digits.slice(4, 8);
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats raw digits into MM/DD/YYYY pattern.
 */
function formatDigits(digits: string): string {
  const d = digits.slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay();
}

const PICKER_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const PICKER_DAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * A date input that auto-formats typed digits into MM/DD/YYYY.
 * Stores value as YYYY-MM-DD (ISO) for backend compatibility.
 * Supports typing digits sequentially and backspace removes one digit at a time.
 * Includes a calendar icon that opens a dropdown date picker.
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
  disabled,
  required,
  className,
  placeholder = 'MM/DD/YYYY',
}: DateInputProps) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [rawDigits, setRawDigits] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerStyle, setPickerStyle] = useState<React.CSSProperties>({});

  // Picker month/year state, initialized from value or today
  const today = new Date();
  const parsedValue = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  const valueYear = parsedValue ? Number(parsedValue[1]) : today.getFullYear();
  const valueMonth = parsedValue ? Number(parsedValue[2]) : today.getMonth() + 1;
  const [pickerMonth, setPickerMonth] = useState(valueMonth);
  const [pickerYear, setPickerYear] = useState(valueYear);

  // When focused, show the formatted digits. When blurred, show the formatted ISO value.
  const displayValue = isFocused ? formatDigits(rawDigits) : isoToDisplay(value ?? '');

  function emitChange(isoValue: string) {
    if (!onChange) return;
    const syntheticEvent = {
      target: { value: isoValue, name },
      currentTarget: { value: isoValue, name },
    } as unknown as React.ChangeEvent<HTMLInputElement>;
    onChange(syntheticEvent);
  }

  function handleFocus(e: React.FocusEvent<HTMLInputElement>) {
    setIsFocused(true);
    // Convert current ISO value to digits for editing
    const currentDisplay = isoToDisplay(value ?? '');
    const digits = currentDisplay.replace(/\D/g, '');
    setRawDigits(digits);
    onFocus?.(e);
  }

  function handleBlur(e: React.FocusEvent<HTMLInputElement>) {
    setIsFocused(false);
    // Emit the final value
    if (rawDigits.length === 8) {
      const iso = displayToIso(formatDigits(rawDigits));
      emitChange(iso);
    } else if (rawDigits.length === 0) {
      emitChange('');
    }
    // If partial, keep existing value (don't clear)
    onBlur?.(e);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const inputValue = e.target.value;
    const digits = inputValue.replace(/\D/g, '').slice(0, 8);
    setRawDigits(digits);

    // Emit change immediately if we have a complete date
    if (digits.length === 8) {
      const iso = displayToIso(formatDigits(digits));
      emitChange(iso);
    } else if (digits.length === 0) {
      emitChange('');
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    // Allow standard keyboard shortcuts
    if (e.ctrlKey || e.metaKey) return;

    // Allow tab, arrow keys
    if (['Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;

    if (e.key === 'Backspace') {
      e.preventDefault();
      const newDigits = rawDigits.slice(0, -1);
      setRawDigits(newDigits);
      if (newDigits.length === 0) {
        emitChange('');
      } else if (newDigits.length === 8) {
        const iso = displayToIso(formatDigits(newDigits));
        emitChange(iso);
      }
      return;
    }

    if (e.key === 'Delete') {
      e.preventDefault();
      const newDigits = rawDigits.slice(0, -1);
      setRawDigits(newDigits);
      if (newDigits.length === 0) {
        emitChange('');
      }
      return;
    }

    // Only allow digit input
    if (/^\d$/.test(e.key)) {
      if (rawDigits.length >= 8) {
        e.preventDefault();
        return;
      }
      // Let handleChange process it
      return;
    }

    // Block non-digit, non-control keys
    if (e.key.length === 1) {
      e.preventDefault();
    }
  }

  // Position and close-on-outside-click for the picker
  useEffect(() => {
    if (!pickerOpen) return;
    function updatePosition() {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setPickerStyle({
        position: 'fixed',
        top: rect.bottom + 4,
        left: rect.left,
        zIndex: 9999,
      });
    }
    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        pickerRef.current &&
        !pickerRef.current.contains(target)
      ) {
        setPickerOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [pickerOpen]);

  function openPicker() {
    if (disabled) return;
    // Sync picker month/year to current value
    if (parsedValue) {
      setPickerMonth(Number(parsedValue[2]));
      setPickerYear(Number(parsedValue[1]));
    } else {
      setPickerMonth(today.getMonth() + 1);
      setPickerYear(today.getFullYear());
    }
    setPickerOpen(true);
  }

  function selectPickerDate(day: number) {
    const iso = `${pickerYear}-${String(pickerMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    emitChange(iso);
    setPickerOpen(false);
  }

  function pickerPrevMonth() {
    if (pickerMonth === 1) {
      setPickerMonth(12);
      setPickerYear(pickerYear - 1);
    } else {
      setPickerMonth(pickerMonth - 1);
    }
  }

  function pickerNextMonth() {
    if (pickerMonth === 12) {
      setPickerMonth(1);
      setPickerYear(pickerYear + 1);
    } else {
      setPickerMonth(pickerMonth + 1);
    }
  }

  const pickerDaysInMonth = getDaysInMonth(pickerYear, pickerMonth);
  const pickerFirstDay = getFirstDayOfWeek(pickerYear, pickerMonth);
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <div ref={containerRef} className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          name={name}
          value={displayValue}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className={cn(
            'w-full rounded-lg border border-border bg-white px-3 py-2 pr-9 text-sm text-text-primary placeholder:text-text-secondary/60 transition-colors',
            'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
            'disabled:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60',
            error && 'border-danger focus:ring-danger/30 focus:border-danger',
            className,
          )}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={openPicker}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary transition-colors disabled:opacity-60"
          aria-label="Open date picker"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
        </button>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}

      {pickerOpen &&
        (createPortal(
          <div
            ref={pickerRef}
            style={pickerStyle}
            className="w-[260px] rounded-lg border border-border bg-white p-3 shadow-lg"
          >
            {/* Month/year nav */}
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={pickerPrevMonth}
                className="rounded p-1 text-text-secondary hover:bg-sidebar hover:text-text-primary"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
              </button>
              <span className="text-sm font-semibold text-text-primary">
                {PICKER_MONTH_NAMES[pickerMonth - 1]} {pickerYear}
              </span>
              <button
                type="button"
                onClick={pickerNextMonth}
                className="rounded p-1 text-text-secondary hover:bg-sidebar hover:text-text-primary"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </button>
            </div>

            {/* Day headers */}
            <div className="grid grid-cols-7 mb-1">
              {PICKER_DAY_HEADERS.map((d) => (
                <div
                  key={d}
                  className="text-center text-[11px] font-medium text-text-secondary py-1"
                >
                  {d}
                </div>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7">
              {Array.from({ length: pickerFirstDay }).map((_, i) => (
                <div key={`e-${i}`} />
              ))}
              {Array.from({ length: pickerDaysInMonth }).map((_, i) => {
                const day = i + 1;
                const dayStr = `${pickerYear}-${String(pickerMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const isSelected = dayStr === value;
                const isToday = dayStr === todayStr;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => selectPickerDate(day)}
                    className={cn(
                      'mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm transition-colors',
                      isSelected
                        ? 'bg-primary text-white font-semibold'
                        : isToday
                          ? 'border border-primary text-primary font-semibold'
                          : 'text-text-primary hover:bg-sidebar',
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        ) as React.ReactNode)}
    </div>
  );
}
