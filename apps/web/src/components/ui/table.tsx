'use client';

import { cn } from '@/lib/utils';
import { useState, useMemo, useEffect, useCallback } from 'react';

interface Column<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
  sortable?: boolean;
  sortValue?: (item: T) => string | number;
  className?: string;
}

interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  onRowClick?: (item: T) => void;
  emptyMessage?: string;
  className?: string;
  getRowKey?: (item: T, index: number) => string | number;
  defaultSortKey?: string;
  defaultSortDirection?: SortDirection;
  /** When set, sort preferences are saved to localStorage under this key */
  persistSortKey?: string;
}

type SortDirection = 'asc' | 'desc';

function loadSavedSort(key: string): { sortKey: string; sortDirection: SortDirection } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`table-sort:${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.sortKey && (parsed.sortDirection === 'asc' || parsed.sortDirection === 'desc')) {
      return parsed;
    }
  } catch {
    /* ignore corrupt data */
  }
  return null;
}

function saveSortPreference(key: string, sortKey: string, sortDirection: SortDirection) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`table-sort:${key}`, JSON.stringify({ sortKey, sortDirection }));
  } catch {
    /* ignore storage errors */
  }
}

export function Table<T>({
  columns,
  data,
  onRowClick,
  emptyMessage = 'No data found',
  className,
  getRowKey,
  defaultSortKey,
  defaultSortDirection = 'asc',
  persistSortKey,
}: TableProps<T>) {
  const saved = persistSortKey ? loadSavedSort(persistSortKey) : null;
  const [sortKey, setSortKey] = useState<string | null>(saved?.sortKey ?? defaultSortKey ?? null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(
    saved?.sortDirection ?? defaultSortDirection,
  );

  const persistSort = useCallback(
    (key: string, direction: SortDirection) => {
      if (persistSortKey) {
        saveSortPreference(persistSortKey, key, direction);
      }
    },
    [persistSortKey],
  );

  // Sync to localStorage when sort changes
  useEffect(() => {
    if (sortKey) {
      persistSort(sortKey, sortDirection);
    }
  }, [sortKey, sortDirection, persistSort]);

  const sortedData = useMemo(() => {
    if (!sortKey) return data;

    const column = columns.find((col) => col.key === sortKey);
    if (!column) return data;

    return [...data].sort((a, b) => {
      const aVal = column.sortValue
        ? column.sortValue(a)
        : (((a as Record<string, unknown>)[sortKey] as string | number) ?? '');
      const bVal = column.sortValue
        ? column.sortValue(b)
        : (((b as Record<string, unknown>)[sortKey] as string | number) ?? '');

      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, sortKey, sortDirection, columns]);

  function handleSort(key: string) {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  }

  function defaultRowKey(item: T, index: number): string | number {
    const record = item as Record<string, unknown>;
    if (record.id != null) return record.id as string | number;
    return index;
  }

  const resolveRowKey = getRowKey || defaultRowKey;

  return (
    <div className={cn('overflow-x-auto rounded-xl border border-border', className)}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-sidebar">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn(
                  'px-4 py-3 text-left font-medium text-text-secondary',
                  col.sortable !== false && 'cursor-pointer select-none hover:text-text-primary',
                  col.className,
                )}
                onClick={() => col.sortable !== false && handleSort(col.key)}
              >
                <span className="inline-flex items-center gap-1">
                  {col.header}
                  {sortKey === col.key && (
                    <span className="text-xs">{sortDirection === 'asc' ? '\u2191' : '\u2193'}</span>
                  )}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedData.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-text-secondary">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sortedData.map((item, index) => (
              <tr
                key={resolveRowKey(item, index)}
                className={cn(
                  'border-b border-border last:border-b-0 transition-colors',
                  onRowClick && 'cursor-pointer hover:bg-primary-50',
                )}
                onClick={() => onRowClick?.(item)}
              >
                {columns.map((col) => (
                  <td key={col.key} className={cn('px-4 py-3', col.className)}>
                    {col.render
                      ? col.render(item)
                      : (((item as Record<string, unknown>)[col.key] as React.ReactNode) ?? '-')}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
