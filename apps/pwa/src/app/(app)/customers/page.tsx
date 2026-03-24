'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { formatAddressLines } from '@/lib/utils';
import { PERMISSIONS, type CustomerListItem, type ApiSuccessResponse } from '@spectra/shared';

export default function CustomersListPage() {
  const router = useRouter();
  const { isWorkspaceOwner, hasPermission, loading: permLoading } = usePermissions();
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');

  const canCreate = isWorkspaceOwner || hasPermission(PERMISSIONS.CUSTOMERS_CREATE_EDIT);

  const loadData = useCallback(async () => {
    try {
      const customersRes = await apiGet<ApiSuccessResponse<CustomerListItem[]>>('/api/customers', {
        includeArchived: true,
      });
      setCustomers(customersRes.data);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!permLoading) loadData();
  }, [loadData, permLoading]);

  if (loading || permLoading) return <PageLoading />;

  const filteredCustomers = customers.filter((c) =>
    activeTab === 'active' ? c.isActive : !c.isActive,
  );

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Customers</h1>
        {canCreate && (
          <Button size="sm" onClick={() => router.push('/customers/create')}>
            + New
          </Button>
        )}
      </div>

      <div className="mb-4 flex gap-1 rounded-lg border border-border bg-sidebar p-1">
        <button
          className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'active'
              ? 'bg-white text-text-primary shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          }`}
          onClick={() => setActiveTab('active')}
        >
          Active
        </button>
        <button
          className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'archived'
              ? 'bg-white text-text-primary shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          }`}
          onClick={() => setActiveTab('archived')}
        >
          Archived
        </button>
      </div>

      {filteredCustomers.length === 0 ? (
        <Card className="text-center">
          <p className="text-sm text-text-secondary">
            {activeTab === 'active' ? 'No active customers.' : 'No archived customers.'}
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredCustomers.map((customer) => (
            <Card
              key={customer.id}
              padding="sm"
              className="active:bg-sidebar/50 cursor-pointer"
              onClick={() => router.push(`/customers/${customer.id}`)}
            >
              <div className="flex items-start justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-sm font-semibold text-text-primary">{customer.name}</span>
                    {!customer.isActive && <Badge variant="secondary">Archived</Badge>}
                  </div>
                  <p className="text-xs text-text-secondary">#{customer.customerNumber}</p>
                  <p className="mt-0.5 text-xs text-text-secondary">
                    {customer.address &&
                      formatAddressLines(customer.address).map((line, i) => (
                        <span key={i} className={i > 0 ? 'block' : ''}>
                          {line}
                        </span>
                      ))}
                  </p>
                </div>
                <svg
                  className="ml-2 mt-1 h-4 w-4 shrink-0 text-text-secondary"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
