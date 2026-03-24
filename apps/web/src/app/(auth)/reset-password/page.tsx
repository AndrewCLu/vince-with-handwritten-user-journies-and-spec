'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { resetPassword as completePasswordReset } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import { PasswordStrengthIndicator } from '@/components/ui/password-strength-indicator';

export default function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [tokenLoaded, setTokenLoaded] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const currentToken = new URLSearchParams(window.location.search).get('token')?.trim() || '';
    setToken(currentToken);
    setTokenLoaded(true);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!token) {
      setError('This reset link is invalid or expired. Please request a new one.');
      return;
    }

    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const result = await completePasswordReset({
        newPassword,
        token,
      });
      if (result.error) {
        setError(result.error.message || 'Failed to reset password');
        return;
      }
      setSuccess(true);
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="text-center">
        <div className="mb-4 flex justify-center">
          <div className="rounded-full bg-success/10 p-3">
            <svg
              className="h-8 w-8 text-success"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
        </div>
        <h2 className="mb-2 text-xl font-semibold text-text-primary">Password updated</h2>
        <p className="mb-6 text-sm text-text-secondary">
          Your password has been reset successfully. You can now sign in with your new password.
        </p>
        <Link
          href="/login"
          className="text-sm text-primary hover:text-primary-hover transition-colors"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h2 className="mb-2 text-xl font-semibold text-text-primary">Set a new password</h2>
      <p className="mb-6 text-sm text-text-secondary">Enter and confirm your new password.</p>

      {tokenLoaded && !token && (
        <div className="mb-4 rounded-lg border border-danger/20 bg-red-50 px-4 py-3 text-sm text-danger">
          This reset link is invalid or expired. Request a new link.
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-danger/20 bg-red-50 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <PasswordInput
            label="New Password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter new password"
            required
            minLength={8}
            autoComplete="new-password"
          />
          {newPassword && (
            <div className="mt-2">
              <PasswordStrengthIndicator password={newPassword} />
            </div>
          )}
        </div>
        <PasswordInput
          label="Confirm Password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Confirm new password"
          required
          minLength={8}
          autoComplete="new-password"
        />
        <Button
          type="submit"
          loading={loading}
          className="mt-2 w-full"
          disabled={!tokenLoaded || !token}
        >
          Reset Password
        </Button>
      </form>

      <div className="mt-6 text-center text-sm">
        <Link href="/login" className="text-primary hover:text-primary-hover transition-colors">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
