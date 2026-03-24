'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { signUp } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { PasswordStrengthIndicator } from '@/components/ui/password-strength-indicator';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export default function SignupPage() {
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [inviteLoaded, setInviteLoaded] = useState(false);

  // Read invite code from URL params and fetch invitation details
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('inviteCode');
    if (inviteCode) {
      setCode(inviteCode);
      fetch(`${API_URL}/api/employees/invitations/${inviteCode}`)
        .then(async (res) => {
          if (res.ok) {
            const json = await res.json();
            setName(json.data.name);
            setEmail(json.data.email);
            setInviteLoaded(true);
          } else {
            setError('Invalid or expired invitation link');
          }
        })
        .catch(() => {
          setError('Invalid or expired invitation link');
        });
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    if (!code.trim()) {
      setError('An invite code is required to create an account');
      return;
    }

    setLoading(true);

    try {
      const result = await signUp.email({
        name,
        email,
        password,
        inviteCode: code,
      } as Parameters<typeof signUp.email>[0]);

      if (result.error) {
        setError(result.error.message || 'Failed to create account');
      } else {
        router.push('/');
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="mb-6 text-xl font-semibold text-text-primary">Create your account</h2>

      {error && (
        <div className="mb-4 rounded-lg border border-danger/20 bg-red-50 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Full Name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="John Doe"
          required
          autoComplete="name"
          disabled={inviteLoaded}
        />

        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@spectra.com"
          required
          autoComplete="email"
          disabled={inviteLoaded}
        />

        <div>
          <PasswordInput
            label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            required
            autoComplete="new-password"
          />
          {password && (
            <div className="mt-2">
              <PasswordStrengthIndicator password={password} />
            </div>
          )}
        </div>

        <PasswordInput
          label="Confirm Password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Confirm your password"
          required
          autoComplete="new-password"
        />

        {!inviteLoaded && (
          <Input
            label="Invite Code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter your invite code"
            required
          />
        )}

        <Button type="submit" loading={loading} className="mt-2 w-full">
          Create Account
        </Button>
      </form>

      <div className="mt-6 text-center text-sm">
        <p className="text-text-secondary">
          Already have an account?{' '}
          <Link href="/login" className="text-primary hover:text-primary-hover transition-colors">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
