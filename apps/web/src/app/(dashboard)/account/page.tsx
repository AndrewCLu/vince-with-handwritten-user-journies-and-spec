'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGet, apiPut, apiPost, apiDelete, apiUploadFile } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import { Tabs } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Loading } from '@/components/ui/loading';
import { PasswordInput } from '@/components/ui/password-input';
import { PasswordStrengthIndicator } from '@/components/ui/password-strength-indicator';
import {
  type MyAccountProfileResponse,
  type SessionInfo,
  type TimesheetSummaryEntry,
  passwordStrength,
  passwordRequirementsSchema,
  PERMISSION_LABELS,
  EMAIL_DIGEST_TIMES,
  EMAIL_DIGEST_TIME_LABELS,
} from '@spectra/shared';

// ─── Profile Tab ────────────────────────────────────────────────────────────

function ProfileTab({
  profile,
  onRefresh,
}: {
  profile: MyAccountProfileResponse;
  onRefresh: () => void;
}) {
  const { addToast } = useToast();
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phoneNumber || '');
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  async function handleSave() {
    if (!name.trim()) {
      addToast('error', 'Name is required');
      return;
    }
    setSaving(true);
    try {
      await apiPut('/api/account/profile', {
        name: name.trim(),
        phoneNumber: phone.trim() || null,
      });
      addToast('success', 'Profile updated');
      onRefresh();
    } catch {
      addToast('error', 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      addToast('error', 'File must be under 5MB');
      return;
    }
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      addToast('error', 'Only JPG and PNG are supported');
      return;
    }
    setUploadingPhoto(true);
    try {
      const url = await apiUploadFile(file, 'profile-photos');
      await apiPut('/api/account/profile', { image: url });
      addToast('success', 'Photo updated');
      onRefresh();
    } catch {
      addToast('error', 'Failed to upload photo');
    } finally {
      setUploadingPhoto(false);
    }
  }

  const initial = (profile.name || 'U').charAt(0).toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      {/* Avatar & editable fields */}
      <Card>
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <div className="relative">
              {profile.image ? (
                <img
                  src={profile.image}
                  alt="Avatar"
                  className="h-16 w-16 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-2xl font-semibold text-primary">
                  {initial}
                </div>
              )}
              <label className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-primary text-white shadow hover:bg-primary-hover transition-colors">
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                  />
                </svg>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  className="hidden"
                  onChange={handlePhotoUpload}
                  disabled={uploadingPhoto}
                />
              </label>
            </div>
            <div>
              <p className="font-semibold text-text-primary">{profile.name}</p>
              <p className="text-sm text-text-secondary">{profile.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input
              label="Phone Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Optional"
            />
          </div>

          <div className="flex justify-end">
            <Button onClick={handleSave} loading={saving}>
              Save Changes
            </Button>
          </div>
        </div>
      </Card>

      {/* Read-only employee info */}
      {profile.employeeId && (
        <Card>
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-text-primary">Employee Information</h3>
              <Badge variant={profile.isActive ? 'success' : 'danger'}>
                {profile.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoField label="Employee Number" value={profile.employeeNumber} />
              <InfoField label="Department" value={profile.department} />
              <InfoField label="Home Base" value={profile.homeBase} />
              <InfoField label="Pay Classification" value={profile.payClassification} />
              <InfoField label="Benefits Package" value={profile.benefits} />
              <InfoField label="Supervisor" value={profile.supervisor} />
            </div>

            {profile.permissions.length > 0 && (
              <div>
                <p className="text-xs font-medium text-text-secondary mb-2">Permissions</p>
                <div className="flex flex-wrap gap-1.5">
                  {profile.permissions.map((p) => (
                    <Badge key={p} variant="secondary">
                      {(PERMISSION_LABELS as Record<string, string>)[p] || p}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <p className="text-xs text-text-secondary italic">
              Contact your administrator to update these fields.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-xs font-medium text-text-secondary">{label}</p>
      <p className="text-sm text-text-primary">{value || '\u2014'}</p>
    </div>
  );
}

// ─── Security Tab ───────────────────────────────────────────────────────────

function SecurityTab({
  profile,
  onRefresh,
}: {
  profile: MyAccountProfileResponse;
  onRefresh: () => void;
}) {
  const { addToast } = useToast();

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [changingPassword, setChangingPassword] = useState(false);

  // Change email state
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailErrors, setEmailErrors] = useState<Record<string, string>>({});
  const [changingEmail, setChangingEmail] = useState(false);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!currentPassword) errors.currentPassword = 'Required';
    const result = passwordRequirementsSchema.safeParse(newPassword);
    if (!result.success) errors.newPassword = result.error.issues[0]?.message || 'Invalid password';
    if (newPassword !== confirmPassword) errors.confirmNewPassword = 'Passwords do not match';

    if (Object.keys(errors).length > 0) {
      setPasswordErrors(errors);
      return;
    }

    setPasswordErrors({});
    setChangingPassword(true);
    try {
      await apiPost('/api/account/change-password', {
        currentPassword,
        newPassword,
        confirmNewPassword: confirmPassword,
      });
      addToast('success', 'Password changed. All other sessions have been logged out.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const message =
        (err as { body?: { error?: string } })?.body?.error || 'Failed to change password';
      setPasswordErrors({ currentPassword: message });
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!newEmail || !/\S+@\S+\.\S+/.test(newEmail)) errors.newEmail = 'Valid email required';
    if (!emailPassword) errors.emailPassword = 'Password required';

    if (Object.keys(errors).length > 0) {
      setEmailErrors(errors);
      return;
    }

    setEmailErrors({});
    setChangingEmail(true);
    try {
      await apiPost('/api/account/change-email', { newEmail, password: emailPassword });
      addToast('success', 'Verification email sent to ' + newEmail);
      setNewEmail('');
      setEmailPassword('');
      onRefresh();
    } catch (err: unknown) {
      const message =
        (err as { body?: { error?: string } })?.body?.error || 'Failed to change email';
      setEmailErrors({ newEmail: message });
    } finally {
      setChangingEmail(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Pending email banner */}
      {profile.pendingEmail && (
        <div className="rounded-lg border border-warning/30 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Pending email change to <strong>{profile.pendingEmail}</strong> &mdash; check your inbox
          to confirm.
        </div>
      )}

      {/* Change Password */}
      <Card>
        <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
          <h3 className="text-sm font-semibold text-text-primary">Change Password</h3>
          <PasswordInput
            label="Current Password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            error={passwordErrors.currentPassword}
            autoComplete="current-password"
          />
          <div>
            <PasswordInput
              label="New Password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              error={passwordErrors.newPassword}
              autoComplete="new-password"
            />
            {newPassword && (
              <div className="mt-2">
                <PasswordStrengthIndicator password={newPassword} />
              </div>
            )}
          </div>
          <PasswordInput
            label="Confirm New Password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={passwordErrors.confirmNewPassword}
            autoComplete="new-password"
          />
          <div className="flex justify-end">
            <Button type="submit" loading={changingPassword}>
              Change Password
            </Button>
          </div>
        </form>
      </Card>

      {/* Change Email */}
      <Card>
        <form onSubmit={handleChangeEmail} className="flex flex-col gap-4">
          <h3 className="text-sm font-semibold text-text-primary">Change Email</h3>
          <Input label="Current Email" value={profile.email} disabled />
          <Input
            label="New Email"
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            error={emailErrors.newEmail}
          />
          <PasswordInput
            label="Password"
            value={emailPassword}
            onChange={(e) => setEmailPassword(e.target.value)}
            error={emailErrors.emailPassword}
            placeholder="Confirm your password"
            autoComplete="current-password"
          />
          <div className="flex justify-end">
            <Button type="submit" loading={changingEmail}>
              Send Verification Email
            </Button>
          </div>
        </form>
      </Card>

      {/* Last Login */}
      {profile.lastLoginAt && (
        <Card>
          <div className="flex items-center gap-2">
            <p className="text-sm text-text-secondary">Last login:</p>
            <p className="text-sm text-text-primary">
              {new Date(profile.lastLoginAt).toLocaleString()}
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}

// ─── Sessions Tab ───────────────────────────────────────────────────────────

function SessionsTab() {
  const { addToast } = useToast();
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showTerminateAll, setShowTerminateAll] = useState(false);
  const [terminatePassword, setTerminatePassword] = useState('');
  const [terminatingAll, setTerminatingAll] = useState(false);

  const fetchSessions = useCallback(async () => {
    try {
      const res = await apiGet<{ data: { sessions: SessionInfo[] } }>('/api/account/sessions');
      setSessions(res.data.sessions);
    } catch {
      addToast('error', 'Failed to load sessions');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  async function handleTerminate(sessionId: string) {
    try {
      await apiDelete(`/api/account/sessions/${sessionId}`);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      addToast('success', 'Session terminated');
    } catch {
      addToast('error', 'Failed to terminate session');
    }
  }

  async function handleTerminateAll() {
    if (!terminatePassword) return;
    setTerminatingAll(true);
    try {
      await apiPost('/api/account/sessions/terminate-all', { password: terminatePassword });
      addToast('success', 'All other sessions terminated');
      setShowTerminateAll(false);
      setTerminatePassword('');
      fetchSessions();
    } catch (err: unknown) {
      const msg =
        (err as { body?: { error?: string } })?.body?.error || 'Failed to terminate sessions';
      addToast('error', msg);
    } finally {
      setTerminatingAll(false);
    }
  }

  if (loading) return <Loading size="md" message="Loading sessions..." />;

  const otherSessions = sessions.filter((s) => !s.isCurrent);

  return (
    <div className="flex flex-col gap-4">
      {otherSessions.length > 0 && (
        <div className="flex justify-end">
          <Button variant="danger" size="sm" onClick={() => setShowTerminateAll(true)}>
            Log out of all other sessions
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {sessions.map((s) => (
          <Card key={s.id}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar text-text-secondary">
                  {s.deviceType === 'mobile' ? (
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3"
                      />
                    </svg>
                  ) : s.deviceType === 'tablet' ? (
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M10.5 19.5h3m-6.75 2.25h10.5a2.25 2.25 0 002.25-2.25V4.5a2.25 2.25 0 00-2.25-2.25H6.75A2.25 2.25 0 004.5 4.5v15a2.25 2.25 0 002.25 2.25z"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z"
                      />
                    </svg>
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    {s.browser} on {s.os}
                    {s.isCurrent && (
                      <Badge variant="primary" className="ml-2">
                        Current
                      </Badge>
                    )}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {s.ipAddress || 'Unknown IP'} &middot; Last active{' '}
                    {new Date(s.lastActive).toLocaleString()}
                    {s.rememberMe && ' \u00b7 Persistent'}
                  </p>
                </div>
              </div>
              {!s.isCurrent && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:text-danger"
                  onClick={() => handleTerminate(s.id)}
                >
                  Terminate
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Dialog
        open={showTerminateAll}
        onClose={() => {
          setShowTerminateAll(false);
          setTerminatePassword('');
        }}
        title="Log Out All Other Sessions"
      >
        <p className="mb-4 text-sm text-text-secondary">
          Enter your password to confirm. This will log you out of all devices except this one.
        </p>
        <PasswordInput
          label="Password"
          value={terminatePassword}
          onChange={(e) => setTerminatePassword(e.target.value)}
          autoFocus
        />
        <div className="mt-4 flex justify-end gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              setShowTerminateAll(false);
              setTerminatePassword('');
            }}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleTerminateAll} loading={terminatingAll}>
            Terminate All
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

// ─── PTO & Time Tab ─────────────────────────────────────────────────────────

function PtoTimeTab({ profile }: { profile: MyAccountProfileResponse }) {
  const { addToast } = useToast();
  const [timesheets, setTimesheets] = useState<TimesheetSummaryEntry[]>([]);
  const [loadingTs, setLoadingTs] = useState(true);

  useEffect(() => {
    apiGet<{ data: { timesheets: TimesheetSummaryEntry[] } }>('/api/account/timesheet-summary')
      .then((res) => setTimesheets(res.data.timesheets))
      .catch(() => addToast('error', 'Failed to load timesheets'))
      .finally(() => setLoadingTs(false));
  }, [addToast]);

  const ptoCategories = [
    { label: 'Vacation', hours: profile.ptoVacationHours, days: profile.ptoVacationDays },
    { label: 'Holiday', hours: profile.ptoHolidayHours, days: profile.ptoHolidayDays },
    { label: 'Sick', hours: profile.ptoSickHours, days: profile.ptoSickDays },
    { label: 'Personal', hours: profile.ptoPersonalHours, days: profile.ptoPersonalDays },
  ];

  const statusVariant = (status: string) => {
    switch (status) {
      case 'APPROVED_BY_PAYROLL':
        return 'success' as const;
      case 'APPROVED_BY_SUPERVISOR':
        return 'primary' as const;
      case 'SUBMITTED':
        return 'warning' as const;
      default:
        return 'default' as const;
    }
  };

  const statusLabel = (status: string) =>
    status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="flex flex-col gap-6">
      {/* PTO Balances */}
      <div>
        <h3 className="text-sm font-semibold text-text-primary mb-3">PTO Balances</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ptoCategories.map((cat) => (
            <Card key={cat.label}>
              <div className="text-center">
                <p className="text-xs font-medium text-text-secondary">{cat.label}</p>
                <p className="text-xl font-bold text-text-primary mt-1">
                  {cat.hours != null ? cat.hours : '\u2014'}
                </p>
                <p className="text-xs text-text-secondary">
                  {cat.hours != null ? 'hours' : ''}
                  {cat.days != null ? ` / ${cat.days} days` : ''}
                </p>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Recent Timesheets */}
      <div>
        <h3 className="text-sm font-semibold text-text-primary mb-3">Recent Timesheets</h3>
        {loadingTs ? (
          <Loading size="sm" message="Loading..." />
        ) : timesheets.length === 0 ? (
          <p className="text-sm text-text-secondary">No timesheets found.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {timesheets.map((ts) => (
              <Card key={ts.id}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      Week of {new Date(ts.weekStartDate).toLocaleDateString()}
                    </p>
                    <p className="text-xs text-text-secondary">{ts.totalHours.toFixed(1)} hours</p>
                  </div>
                  <Badge variant={statusVariant(ts.status)}>{statusLabel(ts.status)}</Badge>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Notifications Tab ──────────────────────────────────────────────────────

function NotificationsTab({
  profile,
  onRefresh,
}: {
  profile: MyAccountProfileResponse;
  onRefresh: () => void;
}) {
  const { addToast } = useToast();
  const [frequency, setFrequency] = useState(profile.emailDigestFrequency);
  const [digestTime, setDigestTime] = useState(profile.emailDigestTime ?? '08:00');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      await apiPut('/api/account/notification-preferences', {
        emailDigestFrequency: frequency,
        emailDigestTime: digestTime,
      });
      addToast('success', 'Notification preferences updated');
      onRefresh();
    } catch {
      addToast('error', 'Failed to update preferences');
    } finally {
      setSaving(false);
    }
  }

  const showDeliveryTime = frequency === 'daily' || frequency === 'weekly';

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div className="flex flex-col gap-4">
          <h3 className="text-sm font-semibold text-text-primary">Email Digest Frequency</h3>
          <p className="text-sm text-text-secondary">
            Choose how often you receive email summaries of your unread alerts.
          </p>
          <Select
            label="Frequency"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as typeof frequency)}
            options={[
              { value: 'immediately', label: 'Immediately (real-time)' },
              { value: 'daily', label: 'Daily summary' },
              { value: 'weekly', label: 'Weekly summary' },
              { value: 'never', label: 'Never' },
            ]}
          />
          {showDeliveryTime && (
            <Select
              label="Delivery Time (Eastern)"
              value={digestTime}
              onChange={(e) => setDigestTime(e.target.value)}
              options={EMAIL_DIGEST_TIMES.map((time) => ({
                value: time,
                label: EMAIL_DIGEST_TIME_LABELS[time],
              }))}
            />
          )}
          <div className="flex justify-end">
            <Button onClick={handleSave} loading={saving}>
              Save
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-text-primary">Alert Preferences</h3>
          <p className="text-sm text-text-secondary">
            Manage which types of alerts you receive in the app.
          </p>
          <Link
            href="/alerts"
            className="text-sm text-primary hover:text-primary-hover transition-colors"
          >
            Go to Alert Preferences &rarr;
          </Link>
        </div>
      </Card>
    </div>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function AccountPage() {
  const { addToast } = useToast();
  const [profile, setProfile] = useState<MyAccountProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await apiGet<{ data: MyAccountProfileResponse }>('/api/account/profile');
      setProfile(res.data);
    } catch {
      addToast('error', 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  if (loading || !profile) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loading size="lg" message="Loading account..." />
      </div>
    );
  }

  const tabs = [
    {
      id: 'profile',
      label: 'Profile',
      content: <ProfileTab profile={profile} onRefresh={fetchProfile} />,
    },
    {
      id: 'security',
      label: 'Security',
      content: <SecurityTab profile={profile} onRefresh={fetchProfile} />,
    },
    {
      id: 'sessions',
      label: 'Sessions',
      content: <SessionsTab />,
    },
    {
      id: 'pto',
      label: 'PTO & Time',
      content: <PtoTimeTab profile={profile} />,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      content: <NotificationsTab profile={profile} onRefresh={fetchProfile} />,
    },
  ];

  return (
    <div>
      <h1 className="text-xl font-bold text-text-primary mb-6">My Account</h1>
      <Tabs tabs={tabs} defaultTab="profile" urlParam="tab" />
    </div>
  );
}
