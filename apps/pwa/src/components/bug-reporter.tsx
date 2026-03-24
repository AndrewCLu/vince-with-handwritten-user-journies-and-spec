'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Dialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { FileUpload } from '@/components/ui/file-upload';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { apiPost } from '@/lib/api';
import { initActivityTracker, addNavigation, getActivitySnapshot } from '@/lib/activity-tracker';
import type { BugReportResponse } from '@spectra/shared';

export function BugReporter() {
  const pathname = usePathname();
  const { addToast } = useToast();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [screenshotUrls, setScreenshotUrls] = useState<string[]>([]);
  const [descriptionError, setDescriptionError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Draggable state
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const movedRef = useRef(false);

  // Track navigation
  const prevPathRef = useRef(pathname);
  useEffect(() => {
    if (pathname !== prevPathRef.current) {
      addNavigation(pathname);
      prevPathRef.current = pathname;
    }
  }, [pathname]);

  // Initialize activity tracker
  useEffect(() => {
    initActivityTracker();
    addNavigation(pathname);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        originX: position.x,
        originY: position.y,
      };
      movedRef.current = false;
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [position],
  );

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      movedRef.current = true;
    }
    setPosition({
      x: dragRef.current.originX + dx,
      y: dragRef.current.originY + dy,
    });
  }, []);

  const handlePointerUp = useCallback(() => {
    if (!movedRef.current) {
      setOpen(true);
    }
    dragRef.current = null;
  }, []);

  const resetForm = useCallback(() => {
    setDescription('');
    setScreenshotUrls([]);
    setDescriptionError('');
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    resetForm();
  }, [resetForm]);

  const handleSubmit = useCallback(async () => {
    if (!description.trim()) {
      setDescriptionError('Please describe the bug');
      return;
    }
    setDescriptionError('');
    setSubmitting(true);

    try {
      const snapshot = getActivitySnapshot();
      await apiPost<{ data: BugReportResponse }>('/api/bug-reports', {
        description: description.trim(),
        currentPage: pathname,
        environment: process.env.NEXT_PUBLIC_ENVIRONMENT || 'development',
        appSource: 'pwa',
        screenshotUrls,
        navigationHistory: snapshot.navigationHistory,
        apiCallHistory: snapshot.apiCallHistory,
        consoleErrors: snapshot.consoleErrors,
        userAgent: navigator.userAgent,
        windowWidth: window.innerWidth,
        windowHeight: window.innerHeight,
      });
      addToast('success', 'Bug report submitted. Thank you!');
      handleClose();
    } catch {
      addToast('error', 'Failed to submit bug report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [description, pathname, screenshotUrls, addToast, handleClose]);

  return (
    <>
      {/* Floating bug report button - positioned above bottom tab bar */}
      <div
        className="fixed bottom-24 right-4 z-50 select-none"
        style={{
          transform: `translate(${position.x}px, ${position.y}px)`,
          touchAction: 'none',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow-lg active:bg-primary-hover transition-colors">
          <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
            />
          </svg>
        </div>
      </div>

      {/* Bug report dialog */}
      <Dialog open={open} onClose={handleClose} title="Report a Bug">
        <div className="flex flex-col gap-4">
          <Textarea
            label="What happened?"
            placeholder="Describe the bug you encountered..."
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (descriptionError) setDescriptionError('');
            }}
            error={descriptionError}
            rows={4}
          />

          <FileUpload
            label="Screenshots (optional)"
            folder="bug-reports"
            accept="image/*"
            multiple
            value={screenshotUrls}
            onChange={(val) => setScreenshotUrls(Array.isArray(val) ? val : val ? [val] : [])}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={handleClose} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} loading={submitting}>
              Submit
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
