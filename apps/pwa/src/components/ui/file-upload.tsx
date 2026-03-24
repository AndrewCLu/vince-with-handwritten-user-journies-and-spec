'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { apiUploadFile, apiPost } from '@/lib/api';
import type { DownloadUrlResponse } from '@spectra/shared';

interface FileUploadProps {
  label?: string;
  accept?: string;
  multiple?: boolean;
  value?: string | string[] | null;
  onChange: (value: string | string[] | null) => void;
  onUploaded?: (fileKey: string) => void;
  folder: string;
  maxSizeMb?: number;
  disabled?: boolean;
  error?: string;
}

interface UploadingFile {
  name: string;
  progress: number;
}

export function FileUpload({
  label,
  accept = 'image/*,.pdf',
  multiple = false,
  value,
  onChange,
  onUploaded,
  folder,
  maxSizeMb = 25,
  disabled = false,
  error,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<UploadingFile[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const supportsImageCapture = accept.includes('image');

  const currentValues: string[] = useMemo(
    () => (Array.isArray(value) ? value : value ? [value] : []),
    [value],
  );

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      setUploadError(null);

      for (const file of fileArray) {
        if (file.size > maxSizeMb * 1024 * 1024) {
          setUploadError(`${file.name} exceeds ${maxSizeMb}MB limit`);
          return;
        }
      }

      setUploading(fileArray.map((f) => ({ name: f.name, progress: 0 })));

      try {
        const keys: string[] = [];
        for (let i = 0; i < fileArray.length; i++) {
          const key = await apiUploadFile(fileArray[i], folder, (progress) => {
            setUploading((prev) => prev.map((u, j) => (j === i ? { ...u, progress } : u)));
          });
          keys.push(key);
        }

        if (multiple) {
          onChange([...currentValues, ...keys]);
        } else {
          onChange(keys[0] ?? null);
        }

        if (onUploaded) {
          for (const key of keys) {
            onUploaded(key);
          }
        }
      } catch {
        setUploadError('Upload failed. Please try again.');
      } finally {
        setUploading([]);
      }
    },
    [folder, maxSizeMb, multiple, currentValues, onChange, onUploaded],
  );

  const handleRemove = useCallback(
    (index: number) => {
      if (multiple) {
        const updated = currentValues.filter((_, i) => i !== index);
        onChange(updated.length > 0 ? updated : null);
      } else {
        onChange(null);
      }
    },
    [multiple, currentValues, onChange],
  );

  const handleViewFile = useCallback(async (key: string) => {
    try {
      const { data } = await apiPost<{ data: DownloadUrlResponse }>('/api/storage/download-url', {
        key,
      });
      window.open(data.downloadUrl, '_blank');
    } catch {
      window.open(key, '_blank');
    }
  }, []);

  const getFileName = (key: string) => {
    const parts = key.split('/');
    const fullName = parts[parts.length - 1];
    const uuidPrefixLen = 37;
    return fullName.length > uuidPrefixLen ? fullName.substring(uuidPrefixLen) : fullName;
  };

  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-sm font-medium text-text-primary">{label}</label>}

      {currentValues.length > 0 && (
        <div className={cn('flex gap-2 flex-wrap', multiple ? 'mb-2' : '')}>
          {currentValues.map((key, i) => (
            <div
              key={key}
              className="flex items-center gap-2 rounded-lg border border-border bg-sidebar px-3 py-1.5 text-sm"
            >
              <button
                type="button"
                onClick={() => handleViewFile(key)}
                className="text-primary hover:underline truncate max-w-[160px]"
              >
                {getFileName(key)}
              </button>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => handleRemove(i)}
                  className="text-text-secondary hover:text-danger transition-colors min-h-[44px] flex items-center"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {(multiple || currentValues.length === 0) && (
        <div
          className={cn(
            'rounded-lg border-2 border-dashed px-4 py-5',
            !disabled && 'border-border',
            disabled && 'border-border bg-sidebar opacity-60',
            error && 'border-danger',
          )}
        >
          <div className="mb-3 flex flex-col items-center text-center">
            <svg
              className="mb-2 h-8 w-8 text-text-secondary/60"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
              />
            </svg>
            <p className="text-sm text-text-secondary">Attach photos or files</p>
            <p className="mt-1 text-xs text-text-secondary/60">Max {maxSizeMb}MB</p>
          </div>
          <div className={cn('grid gap-2', supportsImageCapture ? 'grid-cols-2' : 'grid-cols-1')}>
            <button
              type="button"
              onClick={() => !disabled && inputRef.current?.click()}
              className={cn(
                'rounded-lg border border-border px-3 py-2 text-sm',
                !disabled && 'active:border-primary active:bg-primary/5',
                disabled && 'cursor-not-allowed',
              )}
              disabled={disabled}
            >
              Upload from Device
            </button>
            {supportsImageCapture && (
              <button
                type="button"
                onClick={() => !disabled && cameraInputRef.current?.click()}
                className={cn(
                  'rounded-lg border border-border px-3 py-2 text-sm',
                  !disabled && 'active:border-primary active:bg-primary/5',
                  disabled && 'cursor-not-allowed',
                )}
                disabled={disabled}
              >
                Take Photo
              </button>
            )}
          </div>
        </div>
      )}

      {uploading.length > 0 && (
        <div className="space-y-1">
          {uploading.map((u) => (
            <div key={u.name} className="flex items-center gap-2 text-sm">
              <div className="flex-1 bg-sidebar rounded-full h-2 overflow-hidden">
                <div
                  className="bg-primary h-full transition-all duration-200"
                  style={{ width: `${u.progress}%` }}
                />
              </div>
              <span className="text-text-secondary text-xs w-8 text-right">{u.progress}%</span>
            </div>
          ))}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        disabled={disabled}
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {(error || uploadError) && <p className="text-xs text-danger">{error || uploadError}</p>}
    </div>
  );
}
