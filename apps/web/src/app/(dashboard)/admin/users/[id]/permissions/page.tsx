'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { usePermissions } from '@/lib/permissions-context';
import { cn } from '@/lib/utils';
import {
  PERMISSIONS,
  PERMISSION_LABELS,
  PERMISSION_GROUPS,
  ROLE_PRESETS,
  getAllDependencies,
  getDependents,
  getMatchingRolePresets,
} from '@spectra/shared';
import type { AdminUserInfo, ApiSuccessResponse, Permission } from '@spectra/shared';

export default function EditPermissionsPage() {
  const params = useParams();
  const router = useRouter();
  const { addToast } = useToast();
  const {
    employeeId: myEmployeeId,
    isWorkspaceOwner: iAmOwner,
    refetch: refetchMyPermissions,
  } = usePermissions();

  const employeeId = Number(params.id);

  const [user, setUser] = useState<AdminUserInfo | null>(null);
  const [allUsers, setAllUsers] = useState<AdminUserInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [editPermissions, setEditPermissions] = useState<string[]>([]);
  const [savedPermissions, setSavedPermissions] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [showSelfRemovalConfirm, setShowSelfRemovalConfirm] = useState(false);
  const [showDependencyWarning, setShowDependencyWarning] = useState<{
    permission: Permission;
    dependents: string[];
  } | null>(null);
  const [showPresetRemoveConfirm, setShowPresetRemoveConfirm] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Ownership transfer state
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState<number | null>(null);
  const [transferConfirmName, setTransferConfirmName] = useState('');
  const [transferring, setTransferring] = useState(false);

  // Track which permissions were auto-enabled by dependencies
  const [autoEnabled, setAutoEnabled] = useState<Record<string, string>>({});

  const loadUser = useCallback(async () => {
    try {
      const res = await apiGet<ApiSuccessResponse<AdminUserInfo[]>>(
        '/api/admin/users?includeInactive=true',
      );
      setAllUsers(res.data);
      const found = res.data.find((u) => u.employeeId === employeeId);
      if (!found) {
        addToast('error', 'User not found');
        router.back();
        return;
      }
      setUser(found);
      setEditPermissions([...found.permissions]);
      setSavedPermissions([...found.permissions]);
    } catch {
      addToast('error', 'Failed to load user');
      router.back();
    } finally {
      setLoading(false);
    }
  }, [employeeId, addToast, router]);

  useEffect(() => {
    if (!isNaN(employeeId)) loadUser();
  }, [employeeId, loadUser]);

  const isOwnerTarget = user?.isWorkspaceOwner ?? false;
  const isEditingSelf = user?.employeeId === myEmployeeId;
  const hasUnsavedChanges = useMemo(() => {
    if (editPermissions.length !== savedPermissions.length) return true;
    const sorted1 = [...editPermissions].sort();
    const sorted2 = [...savedPermissions].sort();
    return sorted1.some((p, i) => p !== sorted2[i]);
  }, [editPermissions, savedPermissions]);

  // Role preset matching
  const matchingPresets = useMemo(() => getMatchingRolePresets(editPermissions), [editPermissions]);

  function handlePresetClick(presetKey: string) {
    const preset = ROLE_PRESETS.find((r) => r.key === presetKey);
    if (!preset) return;

    const isActive = matchingPresets.some((m) => m.preset.key === presetKey);
    if (isActive) {
      setShowPresetRemoveConfirm(presetKey);
      return;
    }

    // Enable all preset permissions
    setEditPermissions((prev) => {
      const newSet = new Set(prev);
      for (const p of preset.permissions) {
        newSet.add(p);
      }
      return [...newSet];
    });
    setAutoEnabled({});
  }

  function confirmPresetRemoval() {
    if (!showPresetRemoveConfirm) return;
    const preset = ROLE_PRESETS.find((r) => r.key === showPresetRemoveConfirm);
    if (!preset) return;

    // Find permissions shared with other active presets
    const otherActivePresets = matchingPresets.filter(
      (m) => m.preset.key !== showPresetRemoveConfirm,
    );
    const sharedPerms = new Set<string>();
    for (const other of otherActivePresets) {
      for (const p of other.preset.permissions) sharedPerms.add(p);
    }

    setEditPermissions((prev) =>
      prev.filter((p) => !preset.permissions.includes(p as Permission) || sharedPerms.has(p)),
    );
    setAutoEnabled({});
    setShowPresetRemoveConfirm(null);
  }

  function handleTogglePermission(permission: Permission) {
    const isCurrentlyEnabled = editPermissions.includes(permission);

    if (isCurrentlyEnabled) {
      const dependents = getDependents(permission).filter(
        (d) => d !== permission && editPermissions.includes(d),
      );
      if (dependents.length > 0) {
        setShowDependencyWarning({
          permission,
          dependents: dependents.map((d) => PERMISSION_LABELS[d] || d),
        });
        return;
      }
      setEditPermissions((prev) => prev.filter((p) => p !== permission));
      setAutoEnabled((prev) => {
        const next = { ...prev };
        delete next[permission];
        return next;
      });
    } else {
      const deps = getAllDependencies(permission);
      const newAutoEnabled: Record<string, string> = {};
      setEditPermissions((prev) => {
        const newSet = new Set(prev);
        newSet.add(permission);
        for (const dep of deps) {
          if (!newSet.has(dep)) {
            newSet.add(dep);
            newAutoEnabled[dep] = PERMISSION_LABELS[permission] || permission;
          }
        }
        return [...newSet];
      });
      if (Object.keys(newAutoEnabled).length > 0) {
        setAutoEnabled((prev) => ({ ...prev, ...newAutoEnabled }));
      }
    }
  }

  function confirmDependencyRemoval() {
    if (!showDependencyWarning) return;
    const { permission } = showDependencyWarning;
    const dependents = getDependents(permission).filter((d) => editPermissions.includes(d));
    const depSet = new Set<string>([permission, ...dependents]);
    setEditPermissions((prev) => prev.filter((p) => !depSet.has(p)));
    setAutoEnabled((prev) => {
      const next = { ...prev };
      delete next[permission];
      for (const d of dependents) delete next[d];
      return next;
    });
    setShowDependencyWarning(null);
  }

  function handleDiscard() {
    setEditPermissions([...savedPermissions]);
    setAutoEnabled({});
  }

  async function handleSave(skipSelfCheck = false) {
    if (!user) return;

    if (!skipSelfCheck && isEditingSelf) {
      const hadManage = savedPermissions.includes(PERMISSIONS.ADMIN_MANAGE_USERS);
      const stillHasManage = editPermissions.includes(PERMISSIONS.ADMIN_MANAGE_USERS);
      if (hadManage && !stillHasManage) {
        setShowSelfRemovalConfirm(true);
        return;
      }
    }

    setShowSaveConfirm(false);
    setSubmitting(true);
    try {
      await apiPost('/api/admin/update-user-permissions', {
        employeeId: user.employeeId,
        permissions: editPermissions,
      });
      addToast('success', `Permissions updated for ${user.employeeName}`);
      setSavedPermissions([...editPermissions]);
      setAutoEnabled({});

      if (isEditingSelf) {
        await refetchMyPermissions();
      }
    } catch (err: unknown) {
      const apiErr = err as { body?: { error?: string; message?: string } };
      if (apiErr?.body?.error === 'last_admin') {
        addToast(
          'error',
          'You are the only user who can manage permissions. Removing this would lock everyone out.',
        );
      } else {
        addToast('error', apiErr?.body?.message || 'Failed to update permissions');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransferOwnership() {
    if (!transferTargetId) return;
    const target = allUsers.find((u) => u.employeeId === transferTargetId);
    if (!target) return;
    if (transferConfirmName.trim().toLowerCase() !== target.employeeName.trim().toLowerCase()) {
      addToast('error', 'Please type the exact name of the new owner to confirm');
      return;
    }
    setTransferring(true);
    try {
      await apiPost('/api/admin/transfer-ownership', {
        newOwnerEmployeeId: transferTargetId,
      });
      addToast('success', `Ownership transferred to ${target.employeeName}`);
      setShowTransferDialog(false);
      setTransferTargetId(null);
      setTransferConfirmName('');
      await refetchMyPermissions();
      loadUser();
    } catch (err: unknown) {
      const apiErr = err as { body?: { error?: string; message?: string } };
      addToast('error', apiErr?.body?.message || 'Failed to transfer ownership');
    } finally {
      setTransferring(false);
    }
  }

  // Filter permissions by search query
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return PERMISSION_GROUPS;
    const q = searchQuery.toLowerCase();
    return PERMISSION_GROUPS.map((group) => ({
      ...group,
      permissions: group.permissions.filter((p) => {
        const label = PERMISSION_LABELS[p] || p;
        return label.toLowerCase().includes(q) || group.label.toLowerCase().includes(q);
      }),
    })).filter((group) => group.permissions.length > 0);
  }, [searchQuery]);

  if (loading) return <PageLoading />;
  if (!user) return null;

  // Show transfer ownership only when owner is editing their own page
  const showTransferSection = iAmOwner && isEditingSelf && isOwnerTarget;

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <Button variant="ghost" size="sm" className="p-1.5" onClick={() => router.back()}>
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M10 19l-7-7m0 0l7-7m-7 7h18"
            />
          </svg>
        </Button>
        <div className="flex items-center gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-text-primary">
              Edit Permissions — {user.employeeName}
            </h1>
            <p className="text-sm text-text-secondary">
              #{user.employeeNumber} &middot; {user.email || 'No email'}
            </p>
          </div>
          {isOwnerTarget && (
            <Badge variant="primary" className="shrink-0 text-xs font-semibold">
              Workspace Owner
            </Badge>
          )}
        </div>
      </div>

      {/* Workspace Owner info note */}
      {isOwnerTarget && (
        <div className="mb-6 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
          <p className="text-sm text-primary">
            The Workspace Owner always has full access to every feature. To change permissions,{' '}
            {showTransferSection ? (
              <button
                onClick={() => setShowTransferDialog(true)}
                className="underline underline-offset-2 font-medium hover:text-primary/80"
              >
                transfer ownership
              </button>
            ) : (
              <span>transfer ownership</span>
            )}{' '}
            to another user first.
          </p>
        </div>
      )}

      {/* Role Preset Chips */}
      <div className="mb-6">
        <p className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">
          Role Presets
        </p>
        <div className="flex flex-wrap gap-2">
          {ROLE_PRESETS.map((preset) => {
            const match = matchingPresets.find((m) => m.preset.key === preset.key);
            const isActive = !!match;
            return (
              <button
                key={preset.key}
                onClick={() => !isOwnerTarget && handlePresetClick(preset.key)}
                disabled={isOwnerTarget}
                className={cn(
                  'rounded-full px-4 py-1.5 text-sm font-medium border transition-colors',
                  isOwnerTarget
                    ? 'border-primary bg-primary text-white opacity-60 cursor-not-allowed'
                    : isActive
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-white text-text-secondary hover:border-primary/50 hover:text-text-primary',
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search Filter */}
      <div className="mb-6">
        <Input
          placeholder="Search permissions..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="max-w-sm"
        />
      </div>

      {/* Permission Groups — two-column grid of cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredGroups.map((group) => (
          <div key={group.label} className="rounded-lg border border-border bg-sidebar/30 p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">{group.label}</h3>
            <div className="flex flex-col gap-2.5">
              {group.permissions.map((permission) => {
                // Supervisors implicitly get approvals:view access
                const isSupervisorImplicit =
                  permission === PERMISSIONS.APPROVALS_VIEW &&
                  !isOwnerTarget &&
                  (user?.isSupervisor ?? false);
                const isChecked =
                  isOwnerTarget || editPermissions.includes(permission) || isSupervisorImplicit;
                const autoNote = autoEnabled[permission];
                return (
                  <div key={permission}>
                    <Checkbox
                      checked={isChecked}
                      onChange={() => handleTogglePermission(permission)}
                      disabled={isOwnerTarget || isSupervisorImplicit}
                      label={PERMISSION_LABELS[permission] || permission}
                    />
                    {isSupervisorImplicit && !editPermissions.includes(permission) && (
                      <p className="ml-8 text-[11px] text-text-secondary italic mt-0.5">
                        Granted automatically — this user supervises other employees
                      </p>
                    )}
                    {autoNote && (
                      <p className="ml-8 text-[11px] text-text-secondary italic mt-0.5">
                        Required by &quot;{autoNote}&quot; — auto-enabled
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Sticky Save Bar */}
      {hasUnsavedChanges && !isOwnerTarget && (
        <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-white px-8 py-4 shadow-lg">
          <div className="mx-auto flex max-w-screen-xl items-center justify-between">
            <p className="text-sm text-text-secondary">You have unsaved changes</p>
            <div className="flex items-center gap-3">
              <Button variant="ghost" onClick={handleDiscard}>
                Discard
              </Button>
              <Button onClick={() => setShowSaveConfirm(true)} loading={submitting}>
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Save Confirmation */}
      <ConfirmDialog
        open={showSaveConfirm}
        onClose={() => setShowSaveConfirm(false)}
        onConfirm={() => handleSave()}
        title="Update permissions?"
        message={`Update permissions for ${user.employeeName}?`}
        confirmLabel="Save Changes"
        variant="primary"
        loading={submitting}
      />

      {/* Self-removal Confirmation */}
      <ConfirmDialog
        open={showSelfRemovalConfirm}
        onClose={() => setShowSelfRemovalConfirm(false)}
        onConfirm={() => {
          setShowSelfRemovalConfirm(false);
          handleSave(true);
        }}
        title="Remove your admin access?"
        message="You may lose access to Admin settings and the ability to manage permissions."
        confirmLabel="Remove access"
        variant="danger"
      />

      {/* Dependency Warning */}
      <ConfirmDialog
        open={!!showDependencyWarning}
        onClose={() => setShowDependencyWarning(null)}
        onConfirm={confirmDependencyRemoval}
        title="Permission dependency"
        message={
          showDependencyWarning
            ? `This permission is required by: ${showDependencyWarning.dependents.join(', ')}. Disabling it will also disable those permissions. Continue?`
            : ''
        }
        confirmLabel="Disable all"
        variant="danger"
      />

      {/* Preset Removal Confirmation */}
      <ConfirmDialog
        open={!!showPresetRemoveConfirm}
        onClose={() => setShowPresetRemoveConfirm(null)}
        onConfirm={confirmPresetRemoval}
        title="Remove preset?"
        message={`Remove all ${ROLE_PRESETS.find((r) => r.key === showPresetRemoveConfirm)?.label ?? ''} permissions?`}
        confirmLabel="Remove"
        variant="danger"
      />

      {/* Transfer Ownership Dialog */}
      {showTransferSection && (
        <Dialog
          open={showTransferDialog}
          onClose={() => {
            setShowTransferDialog(false);
            setTransferTargetId(null);
            setTransferConfirmName('');
          }}
          title="Transfer Workspace Ownership"
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-secondary">
              Select an active employee to transfer ownership to. You will no longer be the
              Workspace Owner. This cannot be undone from this page — the new owner would need to
              transfer it back.
            </p>
            <Select
              label="New Owner"
              value={transferTargetId?.toString() ?? ''}
              onChange={(e) => setTransferTargetId(e.target.value ? Number(e.target.value) : null)}
              options={[
                { label: 'Select an employee...', value: '' },
                ...allUsers
                  .filter((u) => u.isActive && u.userId && u.employeeId !== myEmployeeId)
                  .map((u) => ({
                    label: `${u.employeeName} (#${u.employeeNumber})`,
                    value: String(u.employeeId),
                  })),
              ]}
            />
            {transferTargetId && (
              <>
                <p className="text-sm text-text-secondary">
                  To confirm, type the name of the new owner:{' '}
                  <span className="font-semibold text-text-primary">
                    {allUsers.find((u) => u.employeeId === transferTargetId)?.employeeName}
                  </span>
                </p>
                <Input
                  label="Confirm name"
                  value={transferConfirmName}
                  onChange={(e) => setTransferConfirmName(e.target.value)}
                  placeholder="Type the employee's full name"
                />
              </>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setShowTransferDialog(false);
                  setTransferTargetId(null);
                  setTransferConfirmName('');
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={transferring}
                disabled={!transferTargetId}
                onClick={handleTransferOwnership}
              >
                Transfer Ownership
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
