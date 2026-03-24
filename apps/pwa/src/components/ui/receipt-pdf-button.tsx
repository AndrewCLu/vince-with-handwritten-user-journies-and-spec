'use client';

import { useState } from 'react';
import { downloadImageAsPdf } from './image-lightbox';

interface ReceiptPdfButtonProps {
  src: string;
  className?: string;
}

/**
 * Small download icon button that converts a receipt image to PDF and downloads it.
 * Place next to any receipt thumbnail or image.
 */
export function ReceiptPdfButton({ src, className = '' }: ReceiptPdfButtonProps) {
  const [downloading, setDownloading] = useState(false);

  async function handleClick(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadImageAsPdf(src);
    } catch {
      /* download failed silently */
    } finally {
      setDownloading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={downloading}
      title="Download as PDF"
      className={`inline-flex items-center justify-center rounded p-1 text-text-secondary hover:text-primary hover:bg-bg-secondary transition-colors ${className}`}
    >
      {downloading ? (
        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      ) : (
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 3a1 1 0 011 1v7.586l2.293-2.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 111.414-1.414L9 11.586V4a1 1 0 011-1z" />
          <path d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" />
        </svg>
      )}
    </button>
  );
}
