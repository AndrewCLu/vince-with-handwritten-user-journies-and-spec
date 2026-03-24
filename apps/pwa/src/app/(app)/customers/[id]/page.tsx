'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet, apiDelete, apiPut } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { formatDate, formatAddressLines } from '@/lib/utils';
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
  canSignTm: boolean;
  canReceiveTmEmail: boolean;
}

const emptyRepForm: RepFormData = {
  name: '',
  email: '',
  phoneNumber: '',
  canSignTm: false,
  canReceiveTmEmail: false,
};

export default function CustomerDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const { addToast } = useToast();
  const { isWorkspaceOwner, hasPermission, loading: permLoading } = usePermissions();

  const [customer, setCustomer] = useState<CustomerDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [repDialogOpen, setRepDialogOpen] = useState(false);
  const [repDialogMode, setRepDialogMode] = useState<'add' | 'edit'>('add');
  const [editingRepId, setEditingRepId] = useState<number | null>(null);
  const [repForm, setRepForm] = useState<RepFormData>(emptyRepForm);
  const [repSubmitting, setRepSubmitting] = useState(false);
  const [deleteRepConfirmOpen, setDeleteRepConfirmOpen] = useState(false);
  const [deletingRep, setDeletingRep] = useState<CustomerRepresentativeResponse | null>(null);
  const [deleteRepSubmitting, setDeleteRepSubmitting] = useState(false);

  const canEdit = isWorkspaceOwner || hasPermission(PERMISSIONS.CUSTOMERS_CREATE_EDIT);
  const canCreateProject = isWorkspaceOwner || hasPermission(PERMISSIONS.PROJECTS_CREATE_EDIT);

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
    if (!permLoading) loadCustomer();
  }, [loadCustomer, permLoading]);

  async function handleDelete() {
    try {
      await apiDelete(`/api/customers/${id}`);
      addToast('success', 'Customer deleted');
      router.push('/customers');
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
      canSignTm: rep.canSignTm,
      canReceiveTmEmail: rep.canReceiveTmEmail,
    });
    setRepDialogOpen(true);
  }

  function toRepPayload(form: RepFormData) {
    return {
      name: form.name.trim(),
      email: form.email.trim(),
      phoneNumber: form.phoneNumber.trim() || undefined,
      canSignTm: form.canSignTm,
      canReceiveTmEmail: form.canReceiveTmEmail,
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

  async function handleRepSubmit() {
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

  if (loading || permLoading) return <PageLoading />;
  if (!customer)
    return (
      <div className="text-text-secondary">
        <p>Customer not found</p>
      </div>
    );

  const activeProjects = customer.projects.filter((p) => !p.isCompleted);
  const archivedProjects = customer.projects.filter((p) => p.isCompleted);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="min-w-0 flex-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/customers')}
            className="mb-1 -ml-2"
          >
            &larr; Customers
          </Button>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-text-primary truncate">{customer.name}</h1>
            {!customer.isActive && <Badge variant="secondary">Archived</Badge>}
          </div>
        </div>
        {canEdit && (
          <ActionMenu
            items={[
              {
                label: 'Edit Customer',
                onClick: () => router.push(`/customers/${id}/edit`),
              },
              {
                label: customer.isActive ? 'Archive' : 'Unarchive',
                onClick: () => handleToggleArchive(),
              },
              {
                label: 'Delete Customer',
                onClick: () => setDeleteDialogOpen(true),
                variant: 'danger',
              },
            ]}
          />
        )}
      </div>

      <div className="flex flex-col gap-4">
        {/* Customer Info */}
        <Card>
          <CardHeader>
            <CardTitle>Customer Information</CardTitle>
          </CardHeader>
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-xs text-text-secondary">Customer #</dt>
              <dd className="text-sm text-text-primary">{customer.customerNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Created</dt>
              <dd className="text-sm text-text-primary">{formatDate(customer.createdAt)}</dd>
            </div>
            <div className="col-span-2">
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
          </dl>
        </Card>

        {/* Representatives */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Representatives</CardTitle>
              {canEdit && (
                <Button variant="outline" size="sm" onClick={openAddRepDialog}>
                  + Add
                </Button>
              )}
            </div>
          </CardHeader>
          {customer.representatives.length === 0 ? (
            <p className="text-sm text-text-secondary">No representatives</p>
          ) : (
            <div className="flex flex-col gap-3">
              {customer.representatives.map((rep) => (
                <div key={rep.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-start justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-text-primary">{rep.name}</p>
                      <p className="text-xs text-text-secondary">{rep.email}</p>
                      {rep.phoneNumber && (
                        <p className="text-xs text-text-secondary">{rep.phoneNumber}</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {rep.canSignTm && <Badge variant="primary">Can Sign T&amp;M</Badge>}
                        {rep.canReceiveTmEmail && <Badge variant="primary">T&amp;M Email</Badge>}
                      </div>
                    </div>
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
              ))}
            </div>
          )}
        </Card>

        {/* Spectra Representatives */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Spectra Representatives</CardTitle>
              {canEdit && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push(`/customers/${id}/edit`)}
                >
                  Manage
                </Button>
              )}
            </div>
          </CardHeader>
          <p className="text-xs text-text-secondary mb-3">
            Internal employees auto-populated as T&amp;M email recipients for this customer&apos;s
            projects.
          </p>
          {customer.spectraRepresentatives.length === 0 ? (
            <p className="text-sm text-text-secondary">No Spectra representatives assigned.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {customer.spectraRepresentatives.map((sr) => (
                <div key={sr.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-text-primary">{sr.employeeName}</p>
                    {sr.departmentName && <Badge variant="secondary">{sr.departmentName}</Badge>}
                  </div>
                  {sr.employeeEmail && (
                    <p className="mt-1 text-xs text-text-secondary">{sr.employeeEmail}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Active Projects */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Active Projects</CardTitle>
              {canCreateProject && (
                <Button size="sm" onClick={() => router.push(`/projects/create?customerId=${id}`)}>
                  + New Project
                </Button>
              )}
            </div>
          </CardHeader>
          {activeProjects.length === 0 ? (
            <p className="text-sm text-text-secondary">No active projects</p>
          ) : (
            <div className="flex flex-col gap-2">
              {activeProjects.map((project) => (
                <div
                  key={project.id}
                  className="flex items-center justify-between rounded-lg border border-border p-3 active:bg-sidebar/50 cursor-pointer"
                  onClick={() => router.push(`/projects/${project.id}`)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-text-primary truncate">{project.name}</p>
                    <p className="text-xs text-text-secondary">Job #{project.jobNumber}</p>
                    {project.startDate && (
                      <p className="text-xs text-text-secondary">
                        Started {formatDate(project.startDate)}
                      </p>
                    )}
                  </div>
                  <Badge variant={project.jobStatus === 'ACTIVE' ? 'primary' : 'secondary'}>
                    {project.jobStatus}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Archived Projects */}
        {archivedProjects.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Archived Projects</CardTitle>
            </CardHeader>
            <div className="flex flex-col gap-2">
              {archivedProjects.map((project) => (
                <div
                  key={project.id}
                  className="flex items-center justify-between rounded-lg border border-border p-3 active:bg-sidebar/50 cursor-pointer"
                  onClick={() => router.push(`/projects/${project.id}`)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-text-primary truncate">{project.name}</p>
                    <p className="text-xs text-text-secondary">Job #{project.jobNumber}</p>
                  </div>
                  <Badge variant="success">Completed</Badge>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      {/* Delete Customer Dialog */}
      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDelete}
        title="Delete Customer"
        message={`Are you sure you want to delete ${customer.name}? This will also affect all associated projects.`}
      />

      {/* Add/Edit Representative Dialog */}
      <Dialog
        open={repDialogOpen}
        onClose={() => setRepDialogOpen(false)}
        title={repDialogMode === 'add' ? 'Add Representative' : 'Edit Representative'}
      >
        <div className="flex flex-col gap-4">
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
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">
              Can Sign T&amp;M
            </label>
            <div className="flex gap-2">
              <Button
                variant={repForm.canSignTm ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setRepForm((prev) => ({ ...prev, canSignTm: true }))}
              >
                Yes
              </Button>
              <Button
                variant={!repForm.canSignTm ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setRepForm((prev) => ({ ...prev, canSignTm: false }))}
              >
                No
              </Button>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">
              Can Receive T&amp;M Email
            </label>
            <div className="flex gap-2">
              <Button
                variant={repForm.canReceiveTmEmail ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setRepForm((prev) => ({ ...prev, canReceiveTmEmail: true }))}
              >
                Yes
              </Button>
              <Button
                variant={!repForm.canReceiveTmEmail ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setRepForm((prev) => ({ ...prev, canReceiveTmEmail: false }))}
              >
                No
              </Button>
            </div>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setRepDialogOpen(false)}>
              Cancel
            </Button>
            <Button className="flex-1" loading={repSubmitting} onClick={handleRepSubmit}>
              {repDialogMode === 'add' ? 'Add' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Representative Dialog */}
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
