import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000',
});

export const { signIn, signUp, signOut, useSession } = authClient;

async function postAuthRequest(path: string, body: unknown, fallbackMessage: string) {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}${path}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      },
    );

    if (!res.ok) {
      return { error: { message: fallbackMessage } };
    }

    return {};
  } catch {
    return { error: { message: 'An unexpected error occurred' } };
  }
}

export async function requestPasswordReset(params: { email: string; redirectTo: string }) {
  return postAuthRequest('/api/auth/request-password-reset', params, 'Failed to send reset email');
}

export async function resetPassword(params: { newPassword: string; token: string }) {
  return postAuthRequest('/api/auth/reset-password', params, 'Failed to reset password');
}
