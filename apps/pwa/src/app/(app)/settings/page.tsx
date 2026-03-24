'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from '@/lib/auth-client';
import { apiGet, apiPut, apiPost, apiDelete, apiUploadFile } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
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
  passwordRequirementsSchema,
  PERMISSION_LABELS,
  EMAIL_DIGEST_TIMES,
  EMAIL_DIGEST_TIME_LABELS,
} from '@spectra/shared';

type SectionId = 'profile' | 'security' | 'sessions' | 'pto' | 'notifications' | null;

export default function SettingsPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [profile, setProfile] = useState<MyAccountProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [expandedSection, setExpandedSection] = useState<SectionId>(null);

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

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      router.push('/login');
    } catch {
      addToast('error', 'Failed to sign out');
    } finally {
      setSigningOut(false);
    }
  }

  function toggleSection(id: SectionId) {
    setExpandedSection((prev) => (prev === id ? null : id));
  }

  if (loading || !profile) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loading size="lg" message="Loading account..." />
      </div>
    );
  }

  const initial = (profile.name || 'U').charAt(0).toUpperCase();

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold text-text-primary">My Account</h1>
      </div>

      <div className="flex flex-col gap-3">
        {/* User header card */}
        <Card>
          <div className="flex items-center gap-3">
            {profile.image ? (
              <img
                src={profile.image}
                alt="Avatar"
                className="h-12 w-12 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
                {initial}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-text-primary truncate">{profile.name}</p>
              <p className="text-sm text-text-secondary truncate">{profile.email}</p>
            </div>
          </div>
        </Card>

        {/* Pending email banner */}
        {profile.pendingEmail && (
          <div className="rounded-lg border border-warning/30 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Pending email change to <strong>{profile.pendingEmail}</strong> &mdash; check your inbox
            to confirm.
          </div>
        )}

        {/* Profile section */}
        <SectionHeader
          title="Profile"
          expanded={expandedSection === 'profile'}
          onToggle={() => toggleSection('profile')}
        />
        {expandedSection === 'profile' && (
          <ProfileSection profile={profile} onRefresh={fetchProfile} />
        )}

        {/* Security section */}
        <SectionHeader
          title="Security"
          expanded={expandedSection === 'security'}
          onToggle={() => toggleSection('security')}
        />
        {expandedSection === 'security' && (
          <SecuritySection profile={profile} onRefresh={fetchProfile} />
        )}

        {/* Sessions section */}
        <SectionHeader
          title="Sessions"
          expanded={expandedSection === 'sessions'}
          onToggle={() => toggleSection('sessions')}
        />
        {expandedSection === 'sessions' && <SessionsSection />}

        {/* PTO & Time section */}
        <SectionHeader
          title="PTO & Time"
          expanded={expandedSection === 'pto'}
          onToggle={() => toggleSection('pto')}
        />
        {expandedSection === 'pto' && <PtoSection profile={profile} />}

        {/* Notifications section */}
        <SectionHeader
          title="Notifications"
          expanded={expandedSection === 'notifications'}
          onToggle={() => toggleSection('notifications')}
        />
        {expandedSection === 'notifications' && (
          <NotificationsSection profile={profile} onRefresh={fetchProfile} />
        )}

        {/* App info */}
        <Card>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-text-secondary">Version</span>
              <span className="text-sm text-text-secondary">1.0.0</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-text-secondary">Platform</span>
              <span className="text-sm text-text-secondary">PWA</span>
            </div>
            {profile.lastLoginAt && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">Last login</span>
                <span className="text-sm text-text-secondary">
                  {new Date(profile.lastLoginAt).toLocaleDateString()}
                </span>
              </div>
            )}
          </div>
        </Card>

        {/* Sign out */}
        <div className="pb-4">
          <Button variant="danger" className="w-full" loading={signingOut} onClick={handleSignOut}>
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Section Header ─────────────────────────────────────────────────────────

function SectionHeader({
  title,
  expanded,
  onToggle,
}: {
  title: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center justify-between w-full rounded-lg border border-border bg-card px-4 py-3 text-left"
    >
      <span className="text-sm font-semibold text-text-primary">{title}</span>
      <svg
        className={`h-4 w-4 text-text-secondary transition-transform ${expanded ? 'rotate-180' : ''}`}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </button>
  );
}

// ─── Profile Section ────────────────────────────────────────────────────────

function ProfileSection({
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
      addToast('error', 'Only JPG and PNG');
      return;
    }
    try {
      const url = await apiUploadFile(file, 'profile-photos');
      await apiPut('/api/account/profile', { image: url });
      addToast('success', 'Photo updated');
      onRefresh();
    } catch {
      addToast('error', 'Failed to upload photo');
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <label className="cursor-pointer">
              <div className="relative">
                {profile.image ? (
                  <img
                    src={profile.image}
                    alt="Avatar"
                    className="h-14 w-14 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-xl font-semibold text-primary">
                    {(profile.name || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white text-xs">
                  <svg
                    className="h-3 w-3"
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
                </div>
              </div>
              <input
                type="file"
                accept="image/jpeg,image/png"
                className="hidden"
                onChange={handlePhotoUpload}
              />
            </label>
            <p className="text-sm text-text-secondary">Tap to change photo</p>
          </div>
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input
            label="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Optional"
          />
          <Button onClick={handleSave} loading={saving} className="w-full">
            Save Changes
          </Button>
        </div>
      </Card>

      {profile.employeeId && (
        <Card>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-semibold text-text-primary">Employee Info</span>
              <Badge variant={profile.isActive ? 'success' : 'danger'}>
                {profile.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            <InfoRow label="Employee #" value={profile.employeeNumber} />
            <InfoRow label="Department" value={profile.department} />
            <InfoRow label="Home Base" value={profile.homeBase} />
            <InfoRow label="Pay Class" value={profile.payClassification} />
            <InfoRow label="Benefits" value={profile.benefits} />
            <InfoRow label="Supervisor" value={profile.supervisor} />
            {profile.permissions.length > 0 && (
              <div className="mt-1">
                <p className="text-xs text-text-secondary mb-1">Permissions</p>
                <div className="flex flex-wrap gap-1">
                  {profile.permissions.map((p) => (
                    <Badge key={p} variant="secondary">
                      {(PERMISSION_LABELS as Record<string, string>)[p] || p}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs text-text-secondary italic mt-2">
              Contact your administrator to update these fields.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-xs text-text-secondary">{label}</span>
      <span className="text-sm text-text-primary">{value || '\u2014'}</span>
    </div>
  );
}

// ─── Security Section ───────────────────────────────────────────────────────

function SecuritySection({
  profile,
  onRefresh,
}: {
  profile: MyAccountProfileResponse;
  onRefresh: () => void;
}) {
  const { addToast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [changingPassword, setChangingPassword] = useState(false);

  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailErrors, setEmailErrors] = useState<Record<string, string>>({});
  const [changingEmail, setChangingEmail] = useState(false);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!currentPassword) errors.currentPassword = 'Required';
    const result = passwordRequirementsSchema.safeParse(newPassword);
    if (!result.success) errors.newPassword = result.error.issues[0]?.message || 'Invalid';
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
      addToast('success', 'Password changed');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const msg =
        (err as { body?: { error?: string } })?.body?.error || 'Failed to change password';
      setPasswordErrors({ currentPassword: msg });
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
      addToast('success', 'Verification email sent');
      setNewEmail('');
      setEmailPassword('');
      onRefresh();
    } catch (err: unknown) {
      const msg = (err as { body?: { error?: string } })?.body?.error || 'Failed';
      setEmailErrors({ newEmail: msg });
    } finally {
      setChangingEmail(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <form onSubmit={handleChangePassword} className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-text-primary">Change Password</p>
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
          <Button type="submit" loading={changingPassword} className="w-full">
            Change Password
          </Button>
        </form>
      </Card>

      <Card>
        <form onSubmit={handleChangeEmail} className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-text-primary">Change Email</p>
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
            autoComplete="current-password"
          />
          <Button type="submit" loading={changingEmail} className="w-full">
            Send Verification
          </Button>
        </form>
      </Card>
    </div>
  );
}

// ─── Sessions Section ───────────────────────────────────────────────────────

function SessionsSection() {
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

  async function handleTerminate(id: string) {
    try {
      await apiDelete(`/api/account/sessions/${id}`);
      setSessions((prev) => prev.filter((s) => s.id !== id));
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
      const msg = (err as { body?: { error?: string } })?.body?.error || 'Failed';
      addToast('error', msg);
    } finally {
      setTerminatingAll(false);
    }
  }

  if (loading) return <Loading size="sm" message="Loading..." />;

  const otherSessions = sessions.filter((s) => !s.isCurrent);

  return (
    <div className="flex flex-col gap-2">
      {otherSessions.length > 0 && (
        <Button
          variant="danger"
          size="sm"
          className="w-full"
          onClick={() => setShowTerminateAll(true)}
        >
          Log out all other sessions
        </Button>
      )}
      {sessions.map((s) => (
        <Card key={s.id}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-text-primary truncate">
                {s.browser} on {s.os}
                {s.isCurrent && (
                  <Badge variant="primary" className="ml-1">
                    Current
                  </Badge>
                )}
              </p>
              <p className="text-xs text-text-secondary truncate">
                {s.ipAddress || 'Unknown IP'} &middot; {new Date(s.lastActive).toLocaleDateString()}
                {s.rememberMe && ' \u00b7 Persistent'}
              </p>
            </div>
            {!s.isCurrent && (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger shrink-0"
                onClick={() => handleTerminate(s.id)}
              >
                End
              </Button>
            )}
          </div>
        </Card>
      ))}

      <Dialog
        open={showTerminateAll}
        onClose={() => {
          setShowTerminateAll(false);
          setTerminatePassword('');
        }}
        title="Log Out All Other Sessions"
      >
        <p className="mb-3 text-sm text-text-secondary">Enter your password to confirm.</p>
        <PasswordInput
          label="Password"
          value={terminatePassword}
          onChange={(e) => setTerminatePassword(e.target.value)}
          autoFocus
        />
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setShowTerminateAll(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={handleTerminateAll}
            loading={terminatingAll}
          >
            Terminate All
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

// ─── PTO Section ────────────────────────────────────────────────────────────

function PtoSection({ profile }: { profile: MyAccountProfileResponse }) {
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

  const statusLabel = (status: string) =>
    status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        {ptoCategories.map((cat) => (
          <Card key={cat.label}>
            <div className="text-center">
              <p className="text-xs text-text-secondary">{cat.label}</p>
              <p className="text-lg font-bold text-text-primary">{cat.hours ?? '\u2014'}</p>
              <p className="text-xs text-text-secondary">{cat.hours != null ? 'hours' : ''}</p>
            </div>
          </Card>
        ))}
      </div>
      <p className="text-sm font-semibold text-text-primary">Recent Timesheets</p>
      {loadingTs ? (
        <Loading size="sm" />
      ) : timesheets.length === 0 ? (
        <p className="text-sm text-text-secondary">No timesheets found.</p>
      ) : (
        timesheets.map((ts) => (
          <Card key={ts.id}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-text-primary">
                  Week of {new Date(ts.weekStartDate).toLocaleDateString()}
                </p>
                <p className="text-xs text-text-secondary">{ts.totalHours.toFixed(1)} hours</p>
              </div>
              <Badge variant="default">{statusLabel(ts.status)}</Badge>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}

// ─── Notifications Section ──────────────────────────────────────────────────

function NotificationsSection({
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
      addToast('success', 'Preferences updated');
      onRefresh();
    } catch {
      addToast('error', 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  const showDeliveryTime = frequency === 'daily' || frequency === 'weekly';

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-text-primary">Email Digest Frequency</p>
          <Select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as typeof frequency)}
            options={[
              { value: 'immediately', label: 'Immediately' },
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
          <Button onClick={handleSave} loading={saving} className="w-full">
            Save
          </Button>
        </div>
      </Card>
      <Card>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-text-primary">Alert Preferences</p>
          <Link href="/alerts" className="text-sm text-primary">
            Manage alert preferences &rarr;
          </Link>
        </div>
      </Card>
    </div>
  );
}
