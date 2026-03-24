'use client';

import { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';

interface ImageLightboxProps {
  src: string;
  alt?: string;
  onClose: () => void;
}

export async function downloadImageAsPdf(src: string) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load image'));
  });

  const imgWidth = img.naturalWidth;
  const imgHeight = img.naturalHeight;

  // Fit image to letter-size page with margins
  const pageWidth = 210; // A4 width in mm
  const pageHeight = 297; // A4 height in mm
  const margin = 10;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;

  const scale = Math.min(maxWidth / imgWidth, maxHeight / imgHeight, 1);
  const pdfWidth = imgWidth * scale;
  const pdfHeight = imgHeight * scale;

  const pdf = new jsPDF({
    orientation: pdfWidth > pdfHeight ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const actualPageWidth = pdfWidth > pdfHeight ? pageHeight : pageWidth;
  const actualPageHeight = pdfWidth > pdfHeight ? pageWidth : pageHeight;
  const x = (actualPageWidth - pdfWidth) / 2;
  const y = (actualPageHeight - pdfHeight) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = imgWidth;
  canvas.height = imgHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);

  pdf.addImage(dataUrl, 'JPEG', x, y, pdfWidth, pdfHeight);
  pdf.save('receipt.pdf');
}

export function ImageLightbox({ src, alt = 'Image', onClose }: ImageLightboxProps) {
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  async function handleDownloadPdf(e: React.MouseEvent) {
    e.stopPropagation();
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"
      onClick={onClose}
    >
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <button
          type="button"
          className="rounded-full bg-black/50 px-4 py-2 text-sm text-white hover:bg-black/70 transition-colors"
          onClick={handleDownloadPdf}
          disabled={downloading}
        >
          {downloading ? 'Saving...' : 'Download PDF'}
        </button>
        <button
          type="button"
          className="rounded-full bg-black/50 p-2 text-white hover:bg-black/70 transition-colors"
          onClick={onClose}
          aria-label="Close"
        >
          <svg
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <img
        src={src}
        alt={alt}
        className="max-h-[90vh] max-w-[90vw] object-contain"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}
