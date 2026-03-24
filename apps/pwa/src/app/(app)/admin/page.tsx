'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet, apiPatch, apiPut, apiDelete, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ActionMenu } from '@/components/ui/action-menu';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { PERMISSION_LABELS } from '@spectra/shared';
import type {
  AdminUserInfo,
  ApiSuccessResponse,
  EquipmentResponse,
  Permission,
} from '@spectra/shared';

export default function AdminPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [users, setUsers] = useState<AdminUserInfo[]>([]);
  const [equipmentList, setEquipmentList] = useState<EquipmentResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInactive, setShowInactive] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUserInfo | null>(null);
  const [activeSection, setActiveSection] = useState<'users' | 'equipment'>('users');
  const [submitting, setSubmitting] = useState(false);

  // Equipment dialog
  const [eqDialogOpen, setEqDialogOpen] = useState(false);
  const [eqForm, setEqForm] = useState({ name: '', type: '', description: '' });
  const [editingEquipmentId, setEditingEquipmentId] = useState<string | null>(null);
  const [deleteEquipmentId, setDeleteEquipmentId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [usersRes, eqRes] = await Promise.all([
        apiGet<ApiSuccessResponse<AdminUserInfo[]>>('/api/admin/users?includeInactive=true'),
        apiGet<ApiSuccessResponse<EquipmentResponse[]>>('/api/equipment').catch(() => ({
          data: [] as EquipmentResponse[],
        })),
      ]);
      setUsers(usersRes.data);
      setEquipmentList(eqRes.data);
    } catch {
      addToast('error', 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleToggleUserActive() {
    if (!deactivateTarget) return;
    const action = deactivateTarget.isActive ? 'deactivate' : 'reactivate';
    setSubmitting(true);
    try {
      await apiPatch(`/api/employees/${deactivateTarget.employeeId}/${action}`);
      addToast('success', `User ${action}d successfully`);
      setDeactivateTarget(null);
      loadData();
    } catch {
      addToast('error', `Failed to ${action} user`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEquipment() {
    if (!eqForm.name.trim()) return;
    setSubmitting(true);
    try {
      if (editingEquipmentId) {
        await apiPut(`/api/equipment/${editingEquipmentId}`, {
          name: eqForm.name.trim(),
          type: eqForm.type.trim() || null,
          description: eqForm.description.trim() || null,
        });
        addToast('success', 'Equipment updated');
      } else {
        await apiPost('/api/equipment', {
          name: eqForm.name.trim(),
          type: eqForm.type.trim() || null,
          description: eqForm.description.trim() || null,
        });
        addToast('success', 'Equipment created');
      }
      setEqDialogOpen(false);
      setEditingEquipmentId(null);
      setEqForm({ name: '', type: '', description: '' });
      loadData();
    } catch {
      addToast(
        'error',
        editingEquipmentId ? 'Failed to update equipment' : 'Failed to create equipment',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleEditEquipment(eq: EquipmentResponse) {
    setEditingEquipmentId(eq.id);
    setEqForm({
      name: eq.name,
      type: eq.type ?? '',
      description: eq.description ?? '',
    });
    setEqDialogOpen(true);
  }

  async function handleDeleteEquipment(id: string) {
    try {
      await apiDelete(`/api/equipment/${id}`);
      addToast('success', 'Equipment deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete equipment');
    }
  }

  if (loading) return <PageLoading />;

  const linkedUsers = users.filter((u) => u.userId);
  const filteredUsers = showInactive
    ? linkedUsers.filter((u) => !u.isActive)
    : linkedUsers.filter((u) => u.isActive);

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold text-text-primary">Admin</h1>
        <p className="text-xs text-text-secondary mt-0.5">Settings &amp; Management</p>
      </div>

      {/* Section toggle */}
      <div className="mb-4 flex gap-2">
        <Button
          size="sm"
          variant={activeSection === 'users' ? 'primary' : 'outline'}
          onClick={() => setActiveSection('users')}
        >
          Users
        </Button>
        <Button
          size="sm"
          variant={activeSection === 'equipment' ? 'primary' : 'outline'}
          onClick={() => setActiveSection('equipment')}
        >
          Equipment
        </Button>
      </div>

      {activeSection === 'users' && (
        <>
          {/* Active/Inactive toggle */}
          <div className="mb-4 flex gap-2">
            <Button
              size="sm"
              variant={!showInactive ? 'primary' : 'outline'}
              onClick={() => setShowInactive(false)}
            >
              Active ({linkedUsers.filter((u) => u.isActive).length})
            </Button>
            <Button
              size="sm"
              variant={showInactive ? 'primary' : 'outline'}
              onClick={() => setShowInactive(true)}
            >
              Inactive ({linkedUsers.filter((u) => !u.isActive).length})
            </Button>
          </div>

          {/* User list */}
          {filteredUsers.length === 0 ? (
            <Card className="text-center">
              <p className="text-text-secondary text-sm">
                No {showInactive ? 'inactive' : 'active'} users found.
              </p>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredUsers.map((user) => (
                <Card
                  key={user.employeeId}
                  padding="sm"
                  className="active:bg-sidebar/50 cursor-pointer"
                  onClick={() => router.push(`/admin/users/${user.employeeId}/permissions`)}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-text-primary">{user.employeeName}</p>
                      <p className="text-xs text-text-secondary">
                        #{user.employeeNumber} &middot; {user.email}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      {user.isWorkspaceOwner ? (
                        <Badge variant="primary">Owner</Badge>
                      ) : user.isActive ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="default">Inactive</Badge>
                      )}
                      {!user.isWorkspaceOwner && (
                        <ActionMenu
                          items={[
                            {
                              label: 'Edit Permissions',
                              onClick: () =>
                                router.push(`/admin/users/${user.employeeId}/permissions`),
                            },
                            {
                              label: user.isActive ? 'Deactivate User' : 'Reactivate User',
                              onClick: () => setDeactivateTarget(user),
                              ...(user.isActive ? { variant: 'danger' as const } : {}),
                            },
                          ]}
                        />
                      )}
                    </div>
                  </div>
                  {user.permissions.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {user.permissions.map((p) => (
                        <Badge key={p} variant="secondary" className="text-[10px]">
                          {PERMISSION_LABELS[p as Permission] ?? p}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-text-secondary italic">No permissions</p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {activeSection === 'equipment' && (
        <>
          <div className="mb-4 flex justify-end">
            <Button
              size="sm"
              onClick={() => {
                setEditingEquipmentId(null);
                setEqForm({ name: '', type: '', description: '' });
                setEqDialogOpen(true);
              }}
            >
              Add Equipment
            </Button>
          </div>

          {equipmentList.length === 0 ? (
            <Card className="text-center">
              <p className="text-text-secondary text-sm">No equipment configured.</p>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {equipmentList.map((eq) => (
                <Card key={eq.id} padding="sm">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-text-primary">{eq.name}</p>
                      {eq.type && <p className="text-xs text-text-secondary mt-0.5">{eq.type}</p>}
                      {eq.description && (
                        <p className="text-xs text-text-secondary mt-0.5">{eq.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <Badge variant={eq.isActive ? 'success' : 'default'}>
                        {eq.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                      <ActionMenu
                        items={[
                          {
                            label: 'Edit',
                            onClick: () => handleEditEquipment(eq),
                          },
                          {
                            label: 'Delete',
                            onClick: () => setDeleteEquipmentId(eq.id),
                            variant: 'danger',
                          },
                        ]}
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {/* Deactivate/Reactivate user confirmation */}
      <ConfirmDialog
        open={!!deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleToggleUserActive}
        title={deactivateTarget?.isActive ? 'Deactivate User' : 'Reactivate User'}
        message={
          deactivateTarget?.isActive
            ? `Deactivate ${deactivateTarget.employeeName}? They will be logged out and unable to sign in until reactivated.`
            : `Reactivate ${deactivateTarget?.employeeName}? They will be able to sign in again.`
        }
        confirmLabel={deactivateTarget?.isActive ? 'Deactivate' : 'Reactivate'}
        variant={deactivateTarget?.isActive ? 'danger' : 'primary'}
        loading={submitting}
      />

      {/* Equipment dialog */}
      <Dialog
        open={eqDialogOpen}
        onClose={() => {
          setEqDialogOpen(false);
          setEditingEquipmentId(null);
          setEqForm({ name: '', type: '', description: '' });
        }}
        title={editingEquipmentId ? 'Edit Equipment' : 'Add Equipment'}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Name"
            value={eqForm.name}
            onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })}
          />
          <Input
            label="Type"
            value={eqForm.type}
            onChange={(e) => setEqForm({ ...eqForm, type: e.target.value })}
            placeholder="e.g. Crane, Forklift, Generator"
          />
          <Textarea
            label="Description"
            value={eqForm.description}
            onChange={(e) => setEqForm({ ...eqForm, description: e.target.value })}
            placeholder="Optional description"
            rows={3}
          />
          <div className="flex gap-3 pt-2">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => {
                setEqDialogOpen(false);
                setEditingEquipmentId(null);
                setEqForm({ name: '', type: '', description: '' });
              }}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleSaveEquipment}>
              {editingEquipmentId ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleteEquipmentId}
        onClose={() => setDeleteEquipmentId(null)}
        onConfirm={async () => {
          if (deleteEquipmentId) {
            await handleDeleteEquipment(deleteEquipmentId);
            setDeleteEquipmentId(null);
          }
        }}
        title="Delete Equipment"
        message="Are you sure you want to delete this equipment? This action cannot be undone."
      />
    </div>
  );
}
