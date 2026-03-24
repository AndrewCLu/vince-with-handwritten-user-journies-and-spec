'use client';

import { cn } from '@/lib/utils';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
}

export function Select({
  label,
  error,
  options,
  placeholder,
  className,
  id,
  value,
  defaultValue,
  name,
  onChange,
  onBlur,
  onFocus,
  disabled,
  ..._props
}: SelectProps) {
  const selectId = id || label?.toLowerCase().replace(/\s+/g, '-');
  const isControlled = value !== undefined;
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

  const normalizeValue = (next: string | number | readonly string[] | undefined) => {
    if (Array.isArray(next)) {
      return next[0] ?? '';
    }

    if (next === undefined) {
      return '';
    }

    return String(next);
  };

  const [uncontrolledValue, setUncontrolledValue] = useState<string>(() =>
    normalizeValue(defaultValue as string | number | readonly string[] | undefined),
  );

  const selectedValue = isControlled
    ? normalizeValue(value as string | number | readonly string[] | undefined)
    : uncontrolledValue;

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === selectedValue),
    [options, selectedValue],
  );

  useEffect(() => {
    setQuery(selectedOption?.label ?? '');
  }, [selectedOption]);

  const filteredOptions = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return options;
    if (selectedOption && search === selectedOption.label.toLowerCase()) {
      return options;
    }

    return options.filter((option) => option.label.toLowerCase().includes(search));
  }, [options, query, selectedOption]);

  // Reset highlight when filtered list changes
  useEffect(() => {
    setHighlightIndex(-1);
  }, [filteredOptions.length]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (isOpen && listRef.current && highlightIndex >= 0) {
      const offset = placeholder ? highlightIndex + 1 : highlightIndex;
      const item = listRef.current.children[offset] as HTMLElement | undefined;
      item?.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightIndex, isOpen, placeholder]);

  // Position the portaled dropdown relative to the trigger
  useEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    function update() {
      const rect = triggerRef.current!.getBoundingClientRect();
      const dropdownMaxHeight = 228; // max-h-56 (224px) + 4px buffer
      const spaceBelow = window.innerHeight - rect.bottom;
      const flipUp = spaceBelow < dropdownMaxHeight && rect.top > spaceBelow;

      // When flipping up, measure actual dropdown height to position correctly
      const actualHeight = listRef.current?.getBoundingClientRect().height ?? dropdownMaxHeight;

      setDropdownStyle({
        position: 'fixed',
        top: flipUp ? rect.top - actualHeight - 4 : rect.bottom + 4,
        left: rect.left,
        width: rect.width,
      });
    }
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [isOpen]);

  function emitChange(nextValue: string) {
    if (!onChange) return;

    const syntheticEvent = {
      target: { value: nextValue, name },
      currentTarget: { value: nextValue, name },
    } as unknown as React.ChangeEvent<HTMLSelectElement>;

    onChange(syntheticEvent);
  }

  function handleSelect(option: SelectOption) {
    if (!isControlled) {
      setUncontrolledValue(option.value);
    }

    setQuery(option.value ? option.label : '');
    emitChange(option.value);
    setIsOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!isOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
        setHighlightIndex(0);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightIndex((i) => Math.min(i + 1, filteredOptions.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightIndex((i) => Math.max(i - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightIndex >= 0 && filteredOptions[highlightIndex]) {
          handleSelect(filteredOptions[highlightIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        break;
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      {name && <input type="hidden" name={name} value={selectedValue} />}
      <div ref={triggerRef} className="relative">
        <input
          id={selectId}
          type="text"
          autoComplete="off"
          value={query}
          disabled={disabled}
          placeholder={placeholder ?? 'Select...'}
          className={cn(
            'w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text-primary transition-colors',
            'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
            'disabled:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60',
            error && 'border-danger focus:ring-danger/30 focus:border-danger',
            className,
          )}
          onFocus={(event) => {
            setIsOpen(true);
            setHighlightIndex(-1);
            event.currentTarget.select();
            onFocus?.(event as unknown as React.FocusEvent<HTMLSelectElement>);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          onBlur={(event) => {
            window.setTimeout(() => {
              if (selectedOption) {
                setQuery(selectedOption.label);
              } else {
                setQuery('');
                if (!isControlled) {
                  setUncontrolledValue('');
                }
                emitChange('');
              }

              setIsOpen(false);
            }, 120);

            onBlur?.(event as unknown as React.FocusEvent<HTMLSelectElement>);
          }}
        />
        <button
          type="button"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-text-secondary"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setIsOpen((previous) => !previous)}
          disabled={disabled}
          aria-label="Toggle options"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {isOpen &&
          !disabled &&
          (createPortal(
            <div
              ref={listRef}
              style={dropdownStyle}
              className="z-[9999] max-h-56 overflow-auto rounded-lg border border-border bg-white shadow-lg"
            >
              {placeholder && (
                <button
                  type="button"
                  className={cn(
                    'block w-full px-3 py-2 text-left text-sm text-text-secondary hover:bg-surface-secondary',
                    selectedValue === '' && 'bg-surface-secondary font-medium',
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleSelect({ value: '', label: '' })}
                >
                  {placeholder}
                </button>
              )}

              {filteredOptions.length === 0 ? (
                <p className="px-3 py-2 text-sm text-text-secondary">No matches found</p>
              ) : (
                filteredOptions.map((option, i) => (
                  <button
                    key={option.value}
                    type="button"
                    className={cn(
                      'block w-full px-3 py-2 text-left text-sm text-text-primary hover:bg-surface-secondary',
                      option.value === selectedValue && 'bg-surface-secondary font-medium',
                      i === highlightIndex && 'bg-primary/10',
                    )}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setHighlightIndex(i)}
                    onClick={() => handleSelect(option)}
                  >
                    {option.label}
                  </button>
                ))
              )}
            </div>,
            document.body,
          ) as React.ReactNode)}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
