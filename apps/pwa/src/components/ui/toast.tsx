'use client';

import { cn } from '@/lib/utils';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';

type ToastType = 'success' | 'error' | 'info';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
  action?: ToastAction;
}

// Module-level toast store
type Listener = () => void;
let toasts: Toast[] = [];
const listeners = new Set<Listener>();

function getSnapshot(): Toast[] {
  return toasts;
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

const MAX_VISIBLE_TOASTS = 3;

function addToastToStore(
  type: ToastType,
  message: string,
  opts?: { duration?: number; action?: ToastAction },
) {
  const id = Math.random().toString(36).slice(2);
  let updated = [
    ...toasts,
    { id, type, message, duration: opts?.duration ?? 2000, action: opts?.action },
  ];
  // Keep only the most recent toasts when exceeding the limit
  if (updated.length > MAX_VISIBLE_TOASTS) {
    updated = updated.slice(updated.length - MAX_VISIBLE_TOASTS);
  }
  toasts = updated;
  emitChange();
}

function removeToastFromStore(id: string) {
  toasts = toasts.filter((t) => t.id !== id);
  emitChange();
}

export function useToast() {
  return {
    addToast: addToastToStore,
  };
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const currentToasts = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return (
    <>
      {children}
      <div className="fixed bottom-20 left-4 right-4 z-50 flex flex-col gap-2">
        {currentToasts.map((toast) => (
          <ToastItem
            key={toast.id}
            toast={toast}
            onDismiss={() => removeToastFromStore(toast.id)}
          />
        ))}
      </div>
    </>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, toast.duration);
    return () => clearTimeout(timer);
  }, [onDismiss, toast.duration]);

  const typeStyles: Record<ToastType, string> = {
    success: 'border-success bg-emerald-50 text-emerald-800',
    error: 'border-danger bg-red-50 text-red-800',
    info: 'border-primary bg-primary-50 text-primary-700',
  };

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-lg border px-4 py-3 shadow-lg transition-all',
        typeStyles[toast.type],
      )}
    >
      <p className="text-sm font-medium flex-1">{toast.message}</p>
      {toast.action && (
        <button
          onClick={() => {
            toast.action!.onClick();
            onDismiss();
          }}
          className="ml-1 text-sm font-bold underline hover:no-underline min-h-[44px] flex items-center"
        >
          {toast.action.label}
        </button>
      )}
      <button
        onClick={onDismiss}
        className="ml-2 opacity-60 hover:opacity-100 transition-opacity min-h-[44px] flex items-center"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
}
