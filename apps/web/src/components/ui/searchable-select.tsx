'use client';

import { cn } from '@/lib/utils';
import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

interface SearchableSelectOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  error?: string;
  className?: string;
  disabled?: boolean;
  allowCustomValue?: boolean;
  size?: 'default' | 'sm';
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  label,
  error,
  className,
  disabled = false,
  allowCustomValue = false,
  size = 'default',
}: SearchableSelectProps) {
  const inputId = label?.toLowerCase().replace(/\s+/g, '-');
  const isCompact = size === 'sm';
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

  const selectedOption = options.find((o) => o.value === value);
  const selectedLabel = selectedOption?.label ?? (allowCustomValue ? value : '');

  const filtered = search
    ? options.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()))
    : options;

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        if (allowCustomValue && search.trim()) {
          onChange(search.trim());
        }
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [allowCustomValue, search, onChange]);

  // Reset highlight when filtered list changes
  useEffect(() => {
    setHighlightIndex(0);
  }, [search]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (open && listRef.current) {
      const item = listRef.current.children[highlightIndex] as HTMLElement | undefined;
      item?.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightIndex, open]);

  // Position the portaled dropdown relative to the trigger
  useEffect(() => {
    if (!open || !containerRef.current) return;
    function update() {
      const rect = containerRef.current!.getBoundingClientRect();
      const dropdownMaxHeight = 194; // max-h-48 (192px) + 2px buffer
      const spaceBelow = window.innerHeight - rect.bottom;
      const flipUp = spaceBelow < dropdownMaxHeight && rect.top > spaceBelow;

      setDropdownStyle({
        position: 'fixed',
        top: flipUp ? rect.top - dropdownMaxHeight : rect.bottom + 2,
        left: rect.left,
        minWidth: rect.width,
      });
    }
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [open]);

  const handleOpen = useCallback(() => {
    if (disabled) return;
    setOpen(true);
    setSearch(allowCustomValue && value && !selectedOption ? value : '');
    setHighlightIndex(0);
    // Focus input on next tick
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [disabled, allowCustomValue, value, selectedOption]);

  const handleSelect = useCallback(
    (val: string) => {
      onChange(val);
      setOpen(false);
      setSearch('');
    },
    [onChange],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleOpen();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightIndex((i) => Math.min(i + 1, filtered.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightIndex((i) => Math.max(i - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filtered[highlightIndex]) {
          handleSelect(filtered[highlightIndex].value);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setOpen(false);
        break;
    }
  };

  const triggerClasses = isCompact
    ? cn(
        'w-full rounded border border-border bg-white px-1 py-1 text-left text-xs text-text-primary truncate',
        'focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary',
        'disabled:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60',
        !value && 'text-text-secondary',
      )
    : cn(
        'w-full rounded-lg border border-border bg-white px-3 py-2 text-left text-sm text-text-primary truncate',
        'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
        'disabled:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60',
        error && 'border-danger focus:ring-danger/30 focus:border-danger',
        !value && 'text-text-secondary',
      );

  const inputClasses = isCompact
    ? 'w-full rounded border border-primary bg-white px-1 py-1 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-primary/30'
    : cn(
        'w-full rounded-lg border border-primary bg-white px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/30',
        error && 'border-danger focus:ring-danger/30',
      );

  const dropdownItemClasses = isCompact
    ? 'cursor-pointer px-2 py-1 text-xs text-text-primary'
    : 'cursor-pointer px-3 py-2 text-sm text-text-primary';

  return (
    <div className={isCompact ? undefined : 'flex flex-col gap-1.5'}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <div ref={containerRef} className={cn('relative', className)}>
        {/* Trigger button */}
        {!open ? (
          <button
            type="button"
            id={inputId}
            onClick={handleOpen}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            className={triggerClasses}
          >
            {value ? selectedLabel : placeholder}
          </button>
        ) : (
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (allowCustomValue) {
                onChange(e.target.value);
              }
            }}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              if (allowCustomValue && search.trim()) {
                onChange(search.trim());
              }
            }}
            placeholder={selectedLabel || placeholder}
            className={inputClasses}
          />
        )}

        {/* Dropdown */}
        {open &&
          (createPortal(
            <ul
              ref={listRef}
              style={dropdownStyle}
              className={cn(
                'z-[9999] max-h-48 w-max overflow-y-auto border border-border bg-white shadow-lg',
                isCompact ? 'rounded' : 'rounded-lg',
              )}
            >
              {filtered.length === 0 ? (
                <li
                  className={
                    isCompact
                      ? 'px-2 py-1.5 text-xs text-text-secondary'
                      : 'px-3 py-2 text-sm text-text-secondary'
                  }
                >
                  No matches
                </li>
              ) : (
                filtered.map((opt, i) => (
                  <li
                    key={opt.value}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(opt.value);
                    }}
                    onMouseEnter={() => setHighlightIndex(i)}
                    className={cn(
                      dropdownItemClasses,
                      i === highlightIndex && 'bg-primary/10',
                      opt.value === value && 'font-semibold',
                    )}
                  >
                    {opt.label}
                  </li>
                ))
              )}
            </ul>,
            document.body,
          ) as React.ReactNode)}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
