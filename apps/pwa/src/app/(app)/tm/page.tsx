'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { DateInput } from '@/components/ui/date-input';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';
import type { TmSheetResponse, ApiSuccessResponse, CustomerListItem } from '@spectra/shared';

type SortByField = 'tmNumber' | 'createdAt' | 'projectName';
type SortOrder = 'asc' | 'desc';

const sortByOptions = [
  { value: 'createdAt', label: 'Date Created' },
  { value: 'tmNumber', label: 'T&M Number' },
  { value: 'projectName', label: 'Project Name' },
];

const sortOrderOptions = [
  { value: 'desc', label: 'Descending' },
  { value: 'asc', label: 'Ascending' },
];

export default function TmSheetsListPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [sheets, setSheets] = useState<TmSheetResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<SortByField>('createdAt');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [filterCustomerId, setFilterCustomerId] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');

  const loadData = useCallback(async () => {
    try {
      let url = `/api/tm-sheets?sortBy=${sortBy}&sortOrder=${sortOrder}`;
      if (filterCustomerId) url += `&customerId=${filterCustomerId}`;
      if (filterStartDate) url += `&startDate=${filterStartDate}`;
      if (filterEndDate) url += `&endDate=${filterEndDate}`;
      const res = await apiGet<ApiSuccessResponse<TmSheetResponse[]>>(url);
      setSheets(res.data);
    } catch {
      addToast('error', 'Failed to load T&M sheets');
    } finally {
      setLoading(false);
    }
  }, [addToast, sortBy, sortOrder, filterCustomerId, filterStartDate, filterEndDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    apiGet<ApiSuccessResponse<CustomerListItem[]>>('/api/customers').then((res) =>
      setCustomers(res.data),
    );
  }, []);

  async function handleDownloadPdf(sheetId: string, tmNumber: number) {
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      const response = await fetch(`${API_URL}/api/tm-sheets/${sheetId}/pdf`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TM-Tag-${tmNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      addToast('error', 'Failed to download PDF');
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">T&M Sheets</h1>
        <Button size="sm" onClick={() => router.push('/tm/new')}>
          + New
        </Button>
      </div>

      {/* Sort controls */}
      <div className="mb-3 flex gap-2">
        <div className="flex-1">
          <Select
            options={sortByOptions}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortByField)}
            placeholder="Sort by"
          />
        </div>
        <div className="flex-1">
          <Select
            options={sortOrderOptions}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
            placeholder="Order"
          />
        </div>
      </div>

      {/* Filter controls */}
      <div className="mb-3 flex flex-col gap-2">
        <SearchableSelect
          label="Customer"
          value={filterCustomerId}
          onChange={(val) => setFilterCustomerId(val)}
          options={customers
            .filter((c) => c.isActive)
            .map((c) => ({ value: String(c.id), label: c.name }))}
          placeholder="All Customers"
        />
        <div className="flex gap-2">
          <div className="flex-1">
            <DateInput
              label="From"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
            />
          </div>
          <div className="flex-1">
            <DateInput
              label="To"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
            />
          </div>
        </div>
        {(filterCustomerId || filterStartDate || filterEndDate) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFilterCustomerId('');
              setFilterStartDate('');
              setFilterEndDate('');
            }}
          >
            Clear Filters
          </Button>
        )}
      </div>

      {sheets.length === 0 ? (
        <Card className="text-center">
          <p className="text-text-secondary text-sm">No T&M sheets found.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {sheets.map((sheet) => (
            <Card
              key={sheet.id}
              padding="sm"
              className="active:bg-sidebar/50 cursor-pointer"
              onClick={() =>
                sheet.isDraft
                  ? router.push(`/tm/new?draftId=${sheet.id}`)
                  : router.push(`/tm/${sheet.id}`)
              }
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-text-primary">
                      T&M #{sheet.tmNumber}
                    </span>
                    {sheet.isDraft && <Badge variant="warning">Draft</Badge>}
                    {!sheet.isDraft && sheet.status === 'AWAITING_SIGNATURES' && (
                      <Badge variant="warning">Awaiting Signatures</Badge>
                    )}
                    {!sheet.isDraft && sheet.status === 'COMPLETE' && (
                      <Badge variant="success">Complete</Badge>
                    )}
                  </div>
                  <p className="text-xs text-text-secondary truncate">{sheet.projectName}</p>
                  <p className="text-xs text-text-secondary">
                    {sheet.employees.length} employee{sheet.employees.length !== 1 ? 's' : ''} --{' '}
                    {formatDate(sheet.createdAt)}
                  </p>
                </div>
                <div className="flex gap-1 ml-2" onClick={(e) => e.stopPropagation()}>
                  {sheet.isDraft && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => router.push(`/tm/new?draftId=${sheet.id}`)}
                    >
                      Open Draft
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDownloadPdf(sheet.id, sheet.tmNumber)}
                  >
                    PDF
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
