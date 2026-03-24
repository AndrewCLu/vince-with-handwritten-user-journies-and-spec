'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { TabBar } from '@/components/ui/tabs';
import { Table } from '@/components/ui/table';
import { PageLoading } from '@/components/ui/loading';
import { formatDate, formatAddressLines } from '@/lib/utils';
import { usePermissions } from '@/lib/permissions-context';
import { PERMISSIONS, type CustomerListItem, type ApiSuccessResponse } from '@spectra/shared';

export default function ProjectsPage() {
  const router = useRouter();
  const { hasPermission, isWorkspaceOwner } = usePermissions();
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');

  const canCreate = isWorkspaceOwner || hasPermission(PERMISSIONS.CUSTOMERS_CREATE_EDIT);

  useEffect(() => {
    apiGet<ApiSuccessResponse<CustomerListItem[]>>('/api/customers', { includeArchived: true })
      .then((customersRes) => {
        setCustomers(customersRes.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoading />;

  const filteredCustomers = customers.filter((c) =>
    activeTab === 'active' ? c.isActive : !c.isActive,
  );

  const columns = [
    { key: 'customerNumber', header: 'Customer #', sortable: true },
    { key: 'name', header: 'Name', sortable: true },
    {
      key: 'address',
      header: 'Address',
      sortable: true,
      render: (item: CustomerListItem) =>
        item.address ? (
          <>
            {formatAddressLines(item.address).map((line, i) => (
              <span key={i} className={i > 0 ? 'block' : ''}>
                {line}
              </span>
            ))}
          </>
        ) : null,
    },
    {
      key: 'createdAt',
      header: 'Created',
      sortable: true,
      render: (item: CustomerListItem) => formatDate(item.createdAt),
    },
  ];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Customers</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {filteredCustomers.length} customer{filteredCustomers.length !== 1 ? 's' : ''}{' '}
            {activeTab === 'active' ? 'active' : 'archived'}
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => router.push('/projects/customers/create')}>Create Customer</Button>
        )}
      </div>

      <TabBar
        tabs={[
          { id: 'active', label: 'Active' },
          { id: 'archived', label: 'Archived' },
        ]}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as 'active' | 'archived')}
        className="mb-4"
      />

      <Table<CustomerListItem>
        columns={columns}
        data={filteredCustomers}
        onRowClick={(item) => router.push(`/projects/customers/${item.id}`)}
        emptyMessage={activeTab === 'active' ? 'No active customers' : 'No archived customers'}
        persistSortKey="projects:customers"
      />
    </div>
  );
}
