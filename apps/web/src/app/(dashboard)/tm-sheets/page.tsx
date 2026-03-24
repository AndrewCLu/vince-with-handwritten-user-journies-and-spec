'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { FileViewer } from '@/components/ui/file-viewer';
import { formatDate } from '@/lib/utils';
import type { TmSheetResponse, ApiSuccessResponse, CustomerListItem } from '@spectra/shared';

type SortByField = 'tmNumber' | 'createdAt' | 'projectName';
type SortOrder = 'asc' | 'desc';

export default function TmSheetsPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [sheets, setSheets] = useState<TmSheetResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [finalizingId, setFinalizingId] = useState<string | null>(null);
  const [viewPdfUrl, setViewPdfUrl] = useState<string | null>(null);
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
      const tmRes = await apiGet<ApiSuccessResponse<TmSheetResponse[]>>(url);
      setSheets(tmRes.data);
    } catch {
      addToast('error', 'Failed to load data');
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
      if (!response.ok) throw new Error('Failed to download PDF');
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

  async function handleViewPdf(sheetId: string) {
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      const response = await fetch(`${API_URL}/api/tm-sheets/${sheetId}/pdf`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to load PDF');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setViewPdfUrl(url);
    } catch {
      addToast('error', 'Failed to load PDF');
    }
  }

  async function handleFinalize(sheetId: string) {
    setFinalizingId(sheetId);
    try {
      await apiPost(`/api/tm-sheets/${sheetId}/finalize`);
      addToast('success', 'T&M sheet finalized and sent for signatures');
      loadData();
    } catch {
      addToast('error', 'Failed to finalize T&M sheet');
    } finally {
      setFinalizingId(null);
    }
  }

  async function handleRedistributeSignature(sheetId: string) {
    try {
      await apiPost(`/api/tm-sheets/${sheetId}/redistribute-signature`);
      addToast('success', 'Signature request redistributed');
      loadData();
    } catch {
      addToast('error', 'Failed to redistribute signature request');
    }
  }

  async function handleRedistributeFinalCopy(sheetId: string) {
    try {
      await apiPost(`/api/tm-sheets/${sheetId}/redistribute-final-copy`);
      addToast('success', 'Final signed copy redistributed');
      loadData();
    } catch {
      addToast('error', 'Failed to redistribute final signed copy');
    }
  }

  function handleSortClick(field: SortByField) {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  }

  function sortIndicator(field: SortByField) {
    if (sortBy !== field) return null;
    return <span className="text-xs ml-1">{sortOrder === 'asc' ? '\u2191' : '\u2193'}</span>;
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">T&M Sheets</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {sheets.length} sheet{sheets.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Button onClick={() => router.push('/tm-sheets/new')}>New T&M Sheet</Button>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Select
            label="Customer"
            value={filterCustomerId}
            onChange={(e) => setFilterCustomerId(e.target.value)}
            options={customers
              .filter((c) => c.isActive)
              .map((c) => ({ value: String(c.id), label: c.name }))}
            placeholder="All Customers"
          />
        </div>
        <div className="w-40">
          <DateInput
            label="From"
            value={filterStartDate}
            onChange={(e) => setFilterStartDate(e.target.value)}
          />
        </div>
        <div className="w-40">
          <DateInput
            label="To"
            value={filterEndDate}
            onChange={(e) => setFilterEndDate(e.target.value)}
          />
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
          <p className="text-text-secondary">No T&M sheets found.</p>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-sidebar">
                <th
                  className="px-4 py-3 text-left font-medium text-text-secondary cursor-pointer select-none hover:text-text-primary"
                  onClick={() => handleSortClick('tmNumber')}
                >
                  <span className="inline-flex items-center gap-1">
                    T&M #{sortIndicator('tmNumber')}
                  </span>
                </th>
                <th
                  className="px-4 py-3 text-left font-medium text-text-secondary cursor-pointer select-none hover:text-text-primary"
                  onClick={() => handleSortClick('projectName')}
                >
                  <span className="inline-flex items-center gap-1">
                    Project{sortIndicator('projectName')}
                  </span>
                </th>
                <th className="px-4 py-3 text-left font-medium text-text-secondary">Description</th>
                <th className="px-4 py-3 text-left font-medium text-text-secondary">Employees</th>
                <th className="px-4 py-3 text-left font-medium text-text-secondary">
                  Customer Rep
                </th>
                <th
                  className="px-4 py-3 text-left font-medium text-text-secondary cursor-pointer select-none hover:text-text-primary"
                  onClick={() => handleSortClick('createdAt')}
                >
                  <span className="inline-flex items-center gap-1">
                    Created{sortIndicator('createdAt')}
                  </span>
                </th>
                <th className="px-4 py-3 text-left font-medium text-text-secondary" />
              </tr>
            </thead>
            <tbody>
              {sheets.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-border last:border-b-0 transition-colors cursor-pointer hover:bg-primary-50"
                  onClick={() => router.push(`/tm-sheets/${item.id}`)}
                >
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      {item.tmNumber}
                      {item.status === 'DRAFT' && <Badge variant="warning">Draft</Badge>}
                      {item.status === 'AWAITING_SIGNATURES' && (
                        <Badge variant="warning">Awaiting Signatures</Badge>
                      )}
                      {item.status === 'COMPLETE' && <Badge variant="success">Complete</Badge>}
                    </span>
                  </td>
                  <td className="px-4 py-3">{item.projectName || '-'}</td>
                  <td className="px-4 py-3">{item.description || '-'}</td>
                  <td className="px-4 py-3">
                    {item.employees.length} entr{item.employees.length !== 1 ? 'ies' : 'y'}
                  </td>
                  <td className="px-4 py-3">{item.customerRepresentativeName || '-'}</td>
                  <td className="px-4 py-3">{formatDate(item.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {item.isDraft && (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={finalizingId === item.id}
                          onClick={(e: React.MouseEvent) => {
                            e.stopPropagation();
                            handleFinalize(item.id);
                          }}
                        >
                          Finalize
                        </Button>
                      )}
                      {!item.isDraft && item.status === 'AWAITING_SIGNATURES' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e: React.MouseEvent) => {
                            e.stopPropagation();
                            handleRedistributeSignature(item.id);
                          }}
                        >
                          Redistribute for Signature
                        </Button>
                      )}
                      {!item.isDraft && item.status === 'COMPLETE' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e: React.MouseEvent) => {
                            e.stopPropagation();
                            handleRedistributeFinalCopy(item.id);
                          }}
                        >
                          Redistribute Final Copy
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e: React.MouseEvent) => {
                          e.stopPropagation();
                          handleViewPdf(item.id);
                        }}
                      >
                        View PDF
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e: React.MouseEvent) => {
                          e.stopPropagation();
                          handleDownloadPdf(item.id, item.tmNumber);
                        }}
                      >
                        Download
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewPdfUrl && (
        <FileViewer
          src={viewPdfUrl}
          alt="T&M Sheet PDF"
          onClose={() => {
            URL.revokeObjectURL(viewPdfUrl);
            setViewPdfUrl(null);
          }}
        />
      )}
    </div>
  );
}
