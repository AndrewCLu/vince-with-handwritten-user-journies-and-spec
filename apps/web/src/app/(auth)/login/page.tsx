'use client';

import { useState } from 'react';
import Link from 'next/link';
import { signIn } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Checkbox } from '@/components/ui/checkbox';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await signIn.email({
        email,
        password,
        rememberMe,
        fetchOptions: {
          onSuccess: () => {
            window.location.assign('/');
          },
        },
      } as Parameters<typeof signIn.email>[0]);
      if (result.error) {
        setError(result.error.message || 'Invalid email or password');
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="mb-6 text-xl font-semibold text-text-primary">Sign in</h2>

      {error && (
        <div className="mb-4 rounded-lg border border-danger/20 bg-red-50 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@spectra.com"
          required
          autoComplete="email"
        />

        <PasswordInput
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          required
          autoComplete="current-password"
        />

        <Checkbox
          checked={rememberMe}
          onChange={setRememberMe}
          label="Remember me"
          description="Stay signed in for 30 days"
        />

        <Button type="submit" loading={loading} className="mt-2 w-full">
          Sign in
        </Button>
      </form>

      <div className="mt-6 flex flex-col items-center gap-2 text-sm">
        <Link
          href="/forgot-password"
          className="text-primary hover:text-primary-hover transition-colors"
        >
          Forgot your password?
        </Link>
        <p className="text-text-secondary">
          Have an invite code?{' '}
          <Link href="/signup" className="text-primary hover:text-primary-hover transition-colors">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
