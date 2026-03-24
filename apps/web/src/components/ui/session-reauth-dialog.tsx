'use client';

import { useEffect, useState } from 'react';
import { signIn } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface SessionReauthDialogProps {
  isOpen: boolean;
  emailHint?: string;
  onSuccess: () => void;
}

export function SessionReauthDialog({ isOpen, emailHint, onSuccess }: SessionReauthDialogProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setEmail(emailHint ?? '');
    setPassword('');
    setError('');
  }, [emailHint, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const result = await signIn.email({ email, password });
      if (result.error) {
        setError(result.error.message || 'Invalid email or password');
        return;
      }

      onSuccess();
    } catch {
      setError('Failed to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
        <h2 className="text-lg font-semibold text-text-primary">Session expired</h2>
        <p className="mt-2 text-sm text-text-secondary">
          Please sign in again to continue. Your in-progress changes on this page are still here.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-danger/20 bg-red-50 px-3 py-2 text-sm text-danger">
            {error}
          </div>
        )}

        <form className="mt-4 flex flex-col gap-3" onSubmit={handleSubmit}>
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          <Button type="submit" loading={submitting} className="mt-1 w-full">
            Re-authenticate
          </Button>
        </form>
      </div>
    </div>
  );
}
