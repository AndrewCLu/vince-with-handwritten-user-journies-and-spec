'use client';

import { cn } from '@/lib/utils';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ActionMenuItem {
  label: string;
  onClick: () => void;
  variant?: 'default' | 'danger';
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  className?: string;
}

/**
 * A mobile-optimized action menu that opens as a bottom sheet overlay.
 * Tap the three-dot icon to reveal available actions.
 */
export function ActionMenu({ items, className }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div className={cn('inline-block', className)}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="rounded-lg p-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
        aria-label="More actions"
      >
        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>

      {open &&
        (createPortal(
          <div
            ref={overlayRef}
            className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/40"
            onClick={(e) => {
              if (e.target === overlayRef.current) setOpen(false);
            }}
          >
            <div className="w-full max-w-lg rounded-t-xl bg-card border-t border-border shadow-xl pb-safe">
              <div className="flex justify-center py-2">
                <div className="h-1 w-10 rounded-full bg-border" />
              </div>
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={cn(
                    'flex w-full items-center px-5 py-3.5 text-left text-base transition-colors active:bg-sidebar min-h-[48px]',
                    item.variant === 'danger' ? 'text-danger' : 'text-text-primary',
                  )}
                  onClick={(e) => {
                    e.stopPropagation();
                    item.onClick();
                    setOpen(false);
                  }}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                className="flex w-full items-center justify-center border-t border-border px-5 py-3.5 text-base font-medium text-text-secondary active:bg-sidebar min-h-[48px]"
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>,
          document.body,
        ) as React.ReactNode)}
    </div>
  );
}
