'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

interface SearchableOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  label?: string;
  value: string;
  options: SearchableOption[];
  placeholder?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
  emptyMessage?: string;
  allowCustomValue?: boolean;
}

export function SearchableSelect({
  label,
  value,
  options,
  placeholder = 'Search...',
  onChange,
  disabled = false,
  error,
  emptyMessage = 'No matches found',
  allowCustomValue = false,
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [overlayQuery, setOverlayQuery] = useState('');
  const overlayInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value],
  );

  const displayText = selectedOption
    ? selectedOption.label
    : allowCustomValue && value
      ? value
      : '';

  const filteredOptions = useMemo(() => {
    const search = overlayQuery.trim().toLowerCase();
    if (!search) return options;
    return options.filter((option) => option.label.toLowerCase().includes(search));
  }, [options, overlayQuery]);

  // Focus the overlay input when it opens
  useEffect(() => {
    if (isOpen && overlayInputRef.current) {
      // Small delay to ensure the overlay is rendered and keyboard opens
      const timer = setTimeout(() => {
        overlayInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Lock body scroll when overlay is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [isOpen]);

  function openOverlay() {
    if (disabled) return;
    setOverlayQuery('');
    setIsOpen(true);
  }

  function handleSelect(option: SearchableOption) {
    onChange(option.value);
    setIsOpen(false);
  }

  function handleClose() {
    if (allowCustomValue && overlayQuery.trim()) {
      onChange(overlayQuery.trim());
    }
    setIsOpen(false);
  }

  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-sm font-medium text-text-primary">{label}</label>}
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={openOverlay}
          className={cn(
            'w-full rounded-lg border border-border bg-white px-3 py-2.5 text-left text-base text-text-primary transition-colors',
            'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
            'disabled:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60',
            !displayText && 'text-text-secondary',
            error && 'border-danger focus:ring-danger/30 focus:border-danger',
          )}
        >
          <span className="block truncate pr-6">{displayText || placeholder}</span>
        </button>
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-text-secondary">
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </span>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}

      {isOpen &&
        !disabled &&
        (createPortal(
          <div className="fixed inset-0 z-[9999] flex flex-col bg-white">
            {/* Header with search input */}
            <div className="flex items-center gap-2 border-b border-border px-3 py-2 bg-sidebar">
              <button
                type="button"
                onClick={handleClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-secondary active:bg-surface-secondary"
                aria-label="Close"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15.75 19.5L8.25 12l7.5-7.5"
                  />
                </svg>
              </button>
              <input
                ref={overlayInputRef}
                type="text"
                value={overlayQuery}
                placeholder={placeholder}
                className={cn(
                  'flex-1 rounded-lg border border-border bg-white px-3 py-2.5 text-base text-text-primary',
                  'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
                )}
                onChange={(e) => setOverlayQuery(e.target.value)}
              />
              {overlayQuery && (
                <button
                  type="button"
                  onClick={() => setOverlayQuery('')}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-secondary active:bg-surface-secondary"
                  aria-label="Clear search"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              )}
            </div>

            {/* Option list */}
            <div className="flex-1 overflow-auto">
              {filteredOptions.length === 0 ? (
                <p className="px-4 py-6 text-center text-base text-text-secondary">
                  {emptyMessage}
                </p>
              ) : (
                filteredOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={cn(
                      'block w-full border-b border-border/50 px-4 py-3.5 text-left text-base text-text-primary active:bg-surface-secondary min-h-[48px]',
                      option.value === value && 'bg-primary/5 font-medium text-primary',
                    )}
                    onClick={() => handleSelect(option)}
                  >
                    {option.label}
                  </button>
                ))
              )}
            </div>

            {/* Custom value submit for allowCustomValue */}
            {allowCustomValue && overlayQuery.trim() && (
              <div className="border-t border-border px-3 py-2 bg-sidebar">
                <button
                  type="button"
                  onClick={() => {
                    onChange(overlayQuery.trim());
                    setIsOpen(false);
                  }}
                  className="w-full rounded-lg bg-primary px-4 py-3 text-center text-base font-medium text-white active:bg-primary/90"
                >
                  Use &ldquo;{overlayQuery.trim()}&rdquo;
                </button>
              </div>
            )}
          </div>,
          document.body,
        ) as React.ReactNode)}
    </div>
  );
}
