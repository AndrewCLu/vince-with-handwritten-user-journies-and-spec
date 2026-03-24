'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { TabBar } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type {
  AlertResponse,
  ApiSuccessResponse,
  AlertPreferenceResponse,
  AlertFolderValue,
} from '@spectra/shared';
import { AlertFolder, AlertType, CONFIGURABLE_ALERT_TYPES } from '@spectra/shared';

const alertTypeLabels: Partial<
  Record<
    AlertResponse['type'],
    { label: string; variant: 'primary' | 'warning' | 'success' | 'danger' }
  >
> = {
  [AlertType.VENDOR_INVOICE_DUE]: { label: 'Billing Notification', variant: 'warning' },
  [AlertType.PENCIL_COPY_DUE]: { label: 'Pencil Copy', variant: 'warning' },
  [AlertType.FINAL_INVOICE_DUE]: { label: 'Monthly Invoice', variant: 'warning' },
  [AlertType.RECURRING_BILLING_REMINDER]: { label: 'Billing Reminder', variant: 'warning' },
  [AlertType.PROJECT_COMPLETED]: { label: 'Project Completed', variant: 'success' },
  [AlertType.NEW_CUSTOMER_CREATED]: { label: 'New Customer', variant: 'success' },
  [AlertType.NEW_PROJECT_CREATED]: { label: 'New Project', variant: 'primary' },
  [AlertType.NEW_EMPLOYEE_CREATED]: { label: 'New Employee', variant: 'success' },
  [AlertType.REMINDER_DUE]: { label: 'Reminder', variant: 'primary' },
  [AlertType.TIME_OFF_DECISION]: { label: 'Time Off', variant: 'primary' },
  [AlertType.TIMESHEET_REJECTED]: { label: 'Timesheet Sent Back', variant: 'danger' },
};

interface FolderCounts {
  unread: number;
  read: number;
  archived: number;
  trash: number;
}

const folderConfig: { id: AlertFolderValue; label: string }[] = [
  { id: AlertFolder.UNREAD, label: 'Unread' },
  { id: AlertFolder.READ, label: 'Read' },
  { id: AlertFolder.ARCHIVED, label: 'Archived' },
];

const emptyStateMessages: Partial<Record<AlertFolderValue, string>> = {
  [AlertFolder.UNREAD]: 'No unread alerts.',
  [AlertFolder.READ]: 'No read alerts.',
  [AlertFolder.ARCHIVED]: 'No archived alerts.',
};

function getBulkActionLabel(folder: AlertFolderValue): string | null {
  if (folder === AlertFolder.UNREAD) return 'Mark All as Read';
  if (folder === AlertFolder.READ) return 'Archive All';
  if (folder === AlertFolder.ARCHIVED) return 'Delete All';
  return null;
}

function getSummaryText(folder: AlertFolderValue, loading: boolean, count: number): string {
  if (loading) return 'Loading...';
  if (count === 0) {
    if (folder === AlertFolder.UNREAD) return 'All caught up';
    return `0 ${folder} alerts`;
  }
  return `${count} ${folder} alert${count !== 1 ? 's' : ''}`;
}

export default function AlertsPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [activeFolder, setActiveFolder] = useState<AlertFolderValue>(AlertFolder.UNREAD);
  const [alerts, setAlerts] = useState<AlertResponse[]>([]);
  const [folderCounts, setFolderCounts] = useState<FolderCounts>({
    unread: 0,
    read: 0,
    archived: 0,
    trash: 0,
  });
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [preferences, setPreferences] = useState<AlertPreferenceResponse[]>([]);
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [localPreferences, setLocalPreferences] = useState<AlertPreferenceResponse[]>([]);

  const loadFolderCounts = useCallback(async () => {
    try {
      const res = await apiGet<ApiSuccessResponse<FolderCounts>>('/api/alerts/folder-counts');
      setFolderCounts(res.data);
    } catch {
      // silently fail
    }
  }, []);

  const loadAlerts = useCallback(
    async (folder: AlertFolderValue) => {
      setLoading(true);
      try {
        const res = await apiGet<ApiSuccessResponse<AlertResponse[]>>('/api/alerts', { folder });
        setAlerts(res.data);
      } catch {
        addToast('error', 'Failed to load alerts');
      } finally {
        setLoading(false);
      }
    },
    [addToast],
  );

  useEffect(() => {
    loadAlerts(activeFolder);
    loadFolderCounts();

    const interval = setInterval(() => {
      loadAlerts(activeFolder);
      loadFolderCounts();
    }, 30_000);
    return () => clearInterval(interval);
  }, [activeFolder, loadAlerts, loadFolderCounts]);

  function handleFolderChange(folder: AlertFolderValue) {
    setActiveFolder(folder);
  }

  function handleAlertClick(alert: AlertResponse) {
    if (alert.linkUrl) {
      router.push(alert.linkUrl);
    }
  }

  async function handleAction(
    e: React.MouseEvent,
    id: string,
    action: string,
    successMessage: string,
  ) {
    e.stopPropagation();
    setActionId(id);
    try {
      if (action === 'delete') {
        await apiDelete(`/api/alerts/${id}`);
      } else {
        await apiPost(`/api/alerts/${id}/${action}`);
      }
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      addToast('success', successMessage);
      loadFolderCounts();
    } catch {
      addToast('error', `Failed to ${action} alert`);
    } finally {
      setActionId(null);
    }
  }

  async function handleBulkAction() {
    if (alerts.length === 0) return;

    // Archived tab requires confirmation before deleting
    if (activeFolder === AlertFolder.ARCHIVED) {
      setShowDeleteConfirm(true);
      return;
    }

    setBulkActionLoading(true);
    const count = alerts.length;

    try {
      if (activeFolder === AlertFolder.UNREAD) {
        await apiPost('/api/alerts/read-all');
        addToast('success', `Marked ${count} alert${count === 1 ? '' : 's'} as read`);
      } else if (activeFolder === AlertFolder.READ) {
        await apiPost('/api/alerts/archive-all');
        addToast('success', `Archived ${count} alert${count === 1 ? '' : 's'}`);
      }
      setAlerts([]);
      loadFolderCounts();
    } catch {
      addToast('error', 'Bulk action failed');
    } finally {
      setBulkActionLoading(false);
    }
  }

  async function handleDeleteAllArchived() {
    setShowDeleteConfirm(false);
    setBulkActionLoading(true);
    try {
      await apiPost('/api/alerts/delete-archived');
      addToast('success', 'Archived alerts deleted');
      setAlerts([]);
      loadFolderCounts();
    } catch {
      addToast('error', 'Failed to delete archived alerts');
    } finally {
      setBulkActionLoading(false);
    }
  }

  async function openPreferences() {
    setShowPreferences(true);
    setPrefsLoading(true);
    try {
      const res =
        await apiGet<ApiSuccessResponse<AlertPreferenceResponse[]>>('/api/alerts/preferences');
      setPreferences(res.data);
      setLocalPreferences(res.data);
    } catch {
      addToast('error', 'Failed to load preferences');
    } finally {
      setPrefsLoading(false);
    }
  }

  function togglePreference(alertType: string, enabled: boolean) {
    setLocalPreferences((prev) =>
      prev.map((p) => (p.alertType === alertType ? { ...p, enabled } : p)),
    );
  }

  async function savePreferences() {
    setPrefsSaving(true);
    try {
      const changed = localPreferences.filter((lp) => {
        const original = preferences.find((p) => p.alertType === lp.alertType);
        return original && original.enabled !== lp.enabled;
      });
      await Promise.all(
        changed.map((p) =>
          apiPut('/api/alerts/preferences', { alertType: p.alertType, enabled: p.enabled }),
        ),
      );
      setPreferences(localPreferences);
      addToast('success', 'Alert preferences saved');
      setShowPreferences(false);
    } catch {
      addToast('error', 'Failed to save preferences');
    } finally {
      setPrefsSaving(false);
    }
  }

  const tabs = folderConfig.map((f) => ({
    id: f.id,
    label: `${f.label} (${folderCounts[f.id]})`,
  }));

  const summaryText = getSummaryText(activeFolder, loading, alerts.length);
  const bulkActionLabel = getBulkActionLabel(activeFolder);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Alerts</h1>
          <p className="mt-1 text-text-secondary">{summaryText}</p>
        </div>
        <div className="flex items-center gap-2">
          {bulkActionLabel && (
            <Button
              variant="outline"
              loading={bulkActionLoading}
              disabled={loading || alerts.length === 0 || !!actionId}
              onClick={handleBulkAction}
            >
              {bulkActionLabel}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={openPreferences} title="Alert Preferences">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </Button>
        </div>
      </div>

      <TabBar
        tabs={tabs}
        activeTab={activeFolder}
        onTabChange={(id) => handleFolderChange(id as AlertFolderValue)}
        className="mb-6"
      />

      {loading ? (
        <PageLoading />
      ) : alerts.length === 0 ? (
        <Card className="text-center">
          <p className="text-text-secondary">{emptyStateMessages[activeFolder]}</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {alerts.map((alert) => {
            const typeInfo = alertTypeLabels[alert.type] || {
              label: 'Alert',
              variant: 'warning' as const,
            };
            const isClickable = !!alert.linkUrl;
            const isRunningAction = actionId === alert.id;

            return (
              <Card
                key={alert.id}
                className={cn(
                  activeFolder === AlertFolder.UNREAD && 'border-l-4 border-l-primary',
                  activeFolder === AlertFolder.ARCHIVED && 'opacity-60',
                  isClickable && 'cursor-pointer hover:shadow-md transition-shadow',
                )}
                onClick={() => handleAlertClick(alert)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="mb-2 flex items-center gap-2">
                      <Badge variant={typeInfo.variant}>{typeInfo.label}</Badge>
                      {activeFolder === AlertFolder.UNREAD && (
                        <span className="h-2 w-2 rounded-full bg-primary" />
                      )}
                    </div>
                    <h3 className="font-semibold text-text-primary">{alert.title}</h3>
                    <p className="mt-1 text-sm text-text-secondary">{alert.message}</p>
                    <p className="mt-2 text-xs text-text-secondary">
                      {alert.createdByName && (
                        <span className="font-medium text-text-primary">
                          {alert.createdByName}
                          {' \u00b7 '}
                        </span>
                      )}
                      {new Date(alert.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {activeFolder === AlertFolder.UNREAD && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={isRunningAction}
                          disabled={bulkActionLoading}
                          onClick={(e) => handleAction(e, alert.id, 'read', 'Alert marked as read')}
                        >
                          Mark as Read
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={isRunningAction}
                          disabled={bulkActionLoading}
                          onClick={(e) => handleAction(e, alert.id, 'archive', 'Alert archived')}
                        >
                          Archive
                        </Button>
                      </>
                    )}
                    {activeFolder === AlertFolder.READ && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={isRunningAction}
                          disabled={bulkActionLoading}
                          onClick={(e) =>
                            handleAction(e, alert.id, 'unread', 'Alert marked as unread')
                          }
                        >
                          Mark Unread
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={isRunningAction}
                          disabled={bulkActionLoading}
                          onClick={(e) => handleAction(e, alert.id, 'archive', 'Alert archived')}
                        >
                          Archive
                        </Button>
                      </>
                    )}
                    {activeFolder === AlertFolder.ARCHIVED && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={isRunningAction}
                          disabled={bulkActionLoading}
                          onClick={(e) =>
                            handleAction(e, alert.id, 'unarchive', 'Alert unarchived')
                          }
                        >
                          Unarchive
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger"
                          loading={isRunningAction}
                          disabled={bulkActionLoading}
                          onClick={(e) => handleAction(e, alert.id, 'delete', 'Alert deleted')}
                        >
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Delete All Archived Confirmation */}
      <ConfirmDialog
        open={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteAllArchived}
        title="Delete all archived alerts?"
        message="This will permanently delete all archived alerts. This action cannot be undone."
        confirmLabel="Delete All"
        variant="danger"
        loading={bulkActionLoading}
      />

      {/* Alert Preferences Dialog */}
      <Dialog
        open={showPreferences}
        onClose={() => setShowPreferences(false)}
        title="Alert Preferences"
        className="max-w-lg"
      >
        <p className="text-sm text-text-secondary mb-4">
          Choose which types of alerts you receive. Changes apply to future alerts only.
        </p>
        {prefsLoading ? (
          <PageLoading />
        ) : (
          <>
            <div className="space-y-6">
              {CONFIGURABLE_ALERT_TYPES.map((group) => (
                <div key={group.group}>
                  <h3 className="font-semibold text-text-primary mb-3">{group.group}</h3>
                  <div className="space-y-3">
                    {group.types.map((t) => {
                      const pref = localPreferences.find((p) => p.alertType === t.type);
                      const enabled = pref?.enabled ?? true;
                      return (
                        <Checkbox
                          key={t.type}
                          checked={enabled}
                          onChange={() => togglePreference(t.type, !enabled)}
                          label={t.label}
                          description={t.description}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end">
              <Button onClick={savePreferences} loading={prefsSaving}>
                Save
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}
