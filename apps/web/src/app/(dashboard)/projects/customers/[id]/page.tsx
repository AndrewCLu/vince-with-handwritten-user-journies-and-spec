'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet, apiDelete, apiPut } from '@/lib/api';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card, CardTitle } from '@/components/ui/card';
import { Table } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { formatDate, formatAddressLines } from '@/lib/utils';
import { usePermissions } from '@/lib/permissions-context';
import {
  PERMISSIONS,
  type CustomerDetailResponse,
  type CustomerRepresentativeResponse,
  type ApiSuccessResponse,
} from '@spectra/shared';

interface RepFormData {
  name: string;
  email: string;
  phoneNumber: string;
  canSignTm: string;
  canReceiveTmEmail: string;
}

const emptyRepForm: RepFormData = {
  name: '',
  email: '',
  phoneNumber: '',
  canSignTm: 'false',
  canReceiveTmEmail: 'false',
};

export default function CustomerDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const { addToast } = useToast();

  const [customer, setCustomer] = useState<CustomerDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const { hasPermission: ctxHasPermission, isWorkspaceOwner } = usePermissions();
  const canEdit = isWorkspaceOwner || ctxHasPermission(PERMISSIONS.CUSTOMERS_CREATE_EDIT);
  const canCreateProject = isWorkspaceOwner || ctxHasPermission(PERMISSIONS.PROJECTS_CREATE_EDIT);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [repDialogOpen, setRepDialogOpen] = useState(false);
  const [repDialogMode, setRepDialogMode] = useState<'add' | 'edit'>('add');
  const [editingRepId, setEditingRepId] = useState<number | null>(null);
  const [repForm, setRepForm] = useState<RepFormData>(emptyRepForm);
  const [repSubmitting, setRepSubmitting] = useState(false);
  const [deleteRepConfirmOpen, setDeleteRepConfirmOpen] = useState(false);
  const [deletingRep, setDeletingRep] = useState<CustomerRepresentativeResponse | null>(null);
  const [deleteRepSubmitting, setDeleteRepSubmitting] = useState(false);

  const loadCustomer = useCallback(async () => {
    try {
      const custRes = await apiGet<ApiSuccessResponse<CustomerDetailResponse>>(
        `/api/customers/${id}`,
      );
      setCustomer(custRes.data);
    } catch {
      addToast('error', 'Failed to load customer');
    } finally {
      setLoading(false);
    }
  }, [id, addToast]);

  useEffect(() => {
    loadCustomer();
  }, [loadCustomer]);

  async function handleDelete() {
    try {
      await apiDelete(`/api/customers/${id}`);
      addToast('success', 'Customer deleted');
      router.push('/projects');
    } catch {
      addToast('error', 'Failed to delete customer');
    }
  }

  async function handleToggleArchive() {
    try {
      await apiPut(`/api/customers/${id}`, { isActive: !customer?.isActive });
      addToast('success', customer?.isActive ? 'Customer archived' : 'Customer unarchived');
      loadCustomer();
    } catch {
      addToast('error', 'Failed to update customer');
    }
  }

  function openAddRepDialog() {
    setRepDialogMode('add');
    setEditingRepId(null);
    setRepForm(emptyRepForm);
    setRepDialogOpen(true);
  }

  function openEditRepDialog(rep: CustomerRepresentativeResponse) {
    setRepDialogMode('edit');
    setEditingRepId(rep.id);
    setRepForm({
      name: rep.name,
      email: rep.email,
      phoneNumber: rep.phoneNumber ?? '',
      canSignTm: String(rep.canSignTm),
      canReceiveTmEmail: String(rep.canReceiveTmEmail),
    });
    setRepDialogOpen(true);
  }

  function toRepPayload(form: RepFormData) {
    return {
      name: form.name.trim(),
      email: form.email.trim(),
      phoneNumber: form.phoneNumber.trim() || undefined,
      canSignTm: form.canSignTm === 'true',
      canReceiveTmEmail: form.canReceiveTmEmail === 'true',
    };
  }

  function existingRepsPayload() {
    return (customer?.representatives ?? []).map((r) => ({
      name: r.name,
      email: r.email,
      phoneNumber: r.phoneNumber ?? undefined,
      canSignTm: r.canSignTm,
      canReceiveTmEmail: r.canReceiveTmEmail,
    }));
  }

  async function handleRepSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customer) return;
    if (!repForm.name.trim() || !repForm.email.trim()) {
      addToast('error', 'Name and email are required');
      return;
    }
    setRepSubmitting(true);
    try {
      let updatedReps;
      if (repDialogMode === 'add') {
        updatedReps = [...existingRepsPayload(), toRepPayload(repForm)];
      } else {
        updatedReps = customer.representatives.map((r) =>
          r.id === editingRepId
            ? toRepPayload(repForm)
            : {
                name: r.name,
                email: r.email,
                phoneNumber: r.phoneNumber ?? undefined,
                canSignTm: r.canSignTm,
                canReceiveTmEmail: r.canReceiveTmEmail,
              },
        );
      }
      await apiPut(`/api/customers/${id}`, { representatives: updatedReps });
      addToast(
        'success',
        repDialogMode === 'add' ? 'Representative added' : 'Representative updated',
      );
      setRepDialogOpen(false);
      await loadCustomer();
    } catch {
      addToast('error', `Failed to ${repDialogMode === 'add' ? 'add' : 'update'} representative`);
    } finally {
      setRepSubmitting(false);
    }
  }

  async function handleDeleteRep() {
    if (!customer || !deletingRep) return;
    setDeleteRepSubmitting(true);
    try {
      const updatedReps = customer.representatives
        .filter((r) => r.id !== deletingRep.id)
        .map((r) => ({
          name: r.name,
          email: r.email,
          phoneNumber: r.phoneNumber ?? undefined,
          canSignTm: r.canSignTm,
          canReceiveTmEmail: r.canReceiveTmEmail,
        }));
      await apiPut(`/api/customers/${id}`, { representatives: updatedReps });
      addToast('success', 'Representative deleted');
      setDeleteRepConfirmOpen(false);
      setDeletingRep(null);
      await loadCustomer();
    } catch {
      addToast('error', 'Failed to delete representative');
    } finally {
      setDeleteRepSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;
  if (!customer) return <div className="text-text-secondary">Customer not found</div>;

  const activeProjects = customer.projects.filter((p) => !p.isCompleted);
  const archivedProjects = customer.projects.filter((p) => p.isCompleted);

  const projectColumns = [
    { key: 'jobNumber', header: 'Job #', sortable: true },
    { key: 'name', header: 'Project Name', sortable: true },
    {
      key: 'startDate',
      header: 'Start Date',
      sortable: true,
      render: (item: Record<string, unknown>) => formatDate(item.startDate as string | null),
    },
    {
      key: 'completionDeadline',
      header: 'Deadline',
      sortable: true,
      render: (item: Record<string, unknown>) =>
        formatDate(item.completionDeadline as string | null),
    },
  ];

  return (
    <div>
      <Button variant="ghost" onClick={() => router.push('/projects')} className="mb-4">
        &larr; Back to Customers
      </Button>

      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-text-primary">{customer.name}</h1>
          {!customer.isActive && <Badge variant="secondary">Archived</Badge>}
        </div>
        {canEdit && (
          <ActionMenu
            items={[
              {
                label: 'Edit',
                onClick: () => router.push(`/projects/customers/${id}/edit`),
              },
              {
                label: customer.isActive ? 'Archive' : 'Unarchive',
                onClick: () => handleToggleArchive(),
              },
              {
                label: 'Delete',
                onClick: () => setDeleteDialogOpen(true),
                variant: 'danger',
              },
            ]}
          />
        )}
      </div>

      <div className="flex flex-col gap-6">
        <Card>
          <CardTitle>Customer Information</CardTitle>
          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-text-secondary">Customer Number</dt>
              <dd className="text-sm text-text-primary">{customer.customerNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Address</dt>
              <dd className="text-sm text-text-primary">
                {customer.address &&
                  formatAddressLines(customer.address).map((line, i) => (
                    <span key={i} className={i > 0 ? 'block' : ''}>
                      {line}
                    </span>
                  ))}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Created</dt>
              <dd className="text-sm text-text-primary">{formatDate(customer.createdAt)}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <CardTitle>Representatives</CardTitle>
            {canEdit && (
              <Button variant="outline" size="sm" onClick={openAddRepDialog}>
                Add Representative
              </Button>
            )}
          </div>
          {customer.representatives.length === 0 ? (
            <p className="mt-4 text-sm text-text-secondary">No representatives</p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {customer.representatives.map((rep) => (
                <div key={rep.id} className="rounded-lg border border-border p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-text-primary">{rep.name}</p>
                    <div className="flex items-center gap-1">
                      {rep.canSignTm && <Badge variant="primary">Can Sign T&amp;M</Badge>}
                      {rep.canReceiveTmEmail && <Badge variant="primary">T&amp;M Email</Badge>}
                      {canEdit && (
                        <ActionMenu
                          items={[
                            {
                              label: 'Edit',
                              onClick: () => openEditRepDialog(rep),
                            },
                            {
                              label: 'Delete',
                              onClick: () => {
                                setDeletingRep(rep);
                                setDeleteRepConfirmOpen(true);
                              },
                              variant: 'danger',
                            },
                          ]}
                        />
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-text-secondary">{rep.email}</p>
                  {rep.phoneNumber && (
                    <p className="text-sm text-text-secondary">{rep.phoneNumber}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Spectra Representatives</CardTitle>
              <p className="mt-1 text-sm text-text-secondary">
                Internal employees auto-populated as T&amp;M email recipients for this
                customer&apos;s projects.
              </p>
            </div>
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push(`/projects/customers/${id}/edit`)}
              >
                Manage
              </Button>
            )}
          </div>
          {customer.spectraRepresentatives.length === 0 ? (
            <p className="mt-4 text-sm text-text-secondary">No Spectra representatives assigned.</p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {customer.spectraRepresentatives.map((sr) => (
                <div key={sr.id} className="rounded-lg border border-border p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-text-primary">{sr.employeeName}</p>
                    {sr.departmentName && <Badge variant="secondary">{sr.departmentName}</Badge>}
                  </div>
                  {sr.employeeEmail && (
                    <p className="mt-1 text-sm text-text-secondary">{sr.employeeEmail}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="none">
          <div className="flex items-center justify-between px-6 pt-6">
            <CardTitle>Active Projects</CardTitle>
            {canCreateProject && (
              <Button size="sm" onClick={() => router.push(`/projects/create?customerId=${id}`)}>
                Create Project
              </Button>
            )}
          </div>
          <div className="mt-4">
            <Table
              columns={projectColumns}
              data={activeProjects as unknown as Record<string, unknown>[]}
              onRowClick={(item) =>
                router.push(`/projects/${(item as Record<string, unknown>).id}`)
              }
              emptyMessage="No active projects"
              persistSortKey="customer-detail:active-projects"
            />
          </div>
        </Card>

        {archivedProjects.length > 0 && (
          <Card padding="none">
            <div className="px-6 pt-6">
              <CardTitle>Archived Projects</CardTitle>
            </div>
            <div className="mt-4">
              <Table
                columns={projectColumns}
                data={archivedProjects as unknown as Record<string, unknown>[]}
                onRowClick={(item) =>
                  router.push(`/projects/${(item as Record<string, unknown>).id}`)
                }
                emptyMessage="No archived projects"
                persistSortKey="customer-detail:archived-projects"
              />
            </div>
          </Card>
        )}
      </div>

      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete Customer"
      >
        <p className="mb-4 text-sm text-text-secondary">
          Are you sure you want to delete <strong>{customer.name}</strong>? This will also affect
          all associated projects.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteDialogOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete}>
            Delete
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={repDialogOpen}
        onClose={() => setRepDialogOpen(false)}
        title={repDialogMode === 'add' ? 'Add Representative' : 'Edit Representative'}
      >
        <form onSubmit={handleRepSubmit} className="flex flex-col gap-4">
          <Input
            label="Name"
            value={repForm.name}
            onChange={(e) => setRepForm((prev) => ({ ...prev, name: e.target.value }))}
            required
          />
          <Input
            label="Email"
            type="email"
            value={repForm.email}
            onChange={(e) => setRepForm((prev) => ({ ...prev, email: e.target.value }))}
            required
          />
          <Input
            label="Phone"
            value={repForm.phoneNumber}
            onChange={(e) => setRepForm((prev) => ({ ...prev, phoneNumber: e.target.value }))}
          />
          <Select
            label="Can Sign T&M"
            value={repForm.canSignTm}
            onChange={(e) => setRepForm((prev) => ({ ...prev, canSignTm: e.target.value }))}
            options={[
              { value: 'false', label: 'No' },
              { value: 'true', label: 'Yes' },
            ]}
          />
          <Select
            label="Can Receive T&M Email"
            value={repForm.canReceiveTmEmail}
            onChange={(e) => setRepForm((prev) => ({ ...prev, canReceiveTmEmail: e.target.value }))}
            options={[
              { value: 'false', label: 'No' },
              { value: 'true', label: 'Yes' },
            ]}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRepDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={repSubmitting}>
              {repDialogMode === 'add' ? 'Add Representative' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleteRepConfirmOpen}
        onClose={() => {
          setDeleteRepConfirmOpen(false);
          setDeletingRep(null);
        }}
        onConfirm={handleDeleteRep}
        title="Delete Representative"
        message={`Are you sure you want to delete ${deletingRep?.name ?? 'this representative'}? This action cannot be undone.`}
        loading={deleteRepSubmitting}
      />
    </div>
  );
}
